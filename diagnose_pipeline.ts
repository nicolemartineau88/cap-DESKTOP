import { initDatabase, getDatabase } from './src/database/db.ts';
import { CryptoApiService } from './src/services/cryptoApi.ts';
import { MarketDataService } from './src/services/MarketDataService.ts';
import { PromptRepository } from './src/database/repositories.ts';
import { AIEngineService } from './src/services/AIEngineService.ts';
import { PromptService } from './src/services/PromptService.ts';

async function runAudit() {
  console.log('================================================================');
  console.log('         MARKET DATA PIPELINE DEBUGGING AUDIT STARTING          ');
  console.log('================================================================');

  // Initialize SQLite Database
  console.log('\n[1] INITIALIZING DATABASE...');
  try {
    initDatabase();
    console.log('SUCCESS: Database initialized.');
  } catch (err: any) {
    console.error('ERROR: Failed to initialize database:', err.message);
  }

  const db = getDatabase();

  // Step 1: Current BTC price returned by the Exchange API
  console.log('\n[2] STEP 1: FETCHING BTC PRICE DIRECTLY FROM EXCHANGE API...');
  let apiBtcPrice: any = null;
  try {
    const ticker = await CryptoApiService.getTicker('BTC');
    apiBtcPrice = ticker;
    console.log(`API Binance/Gate.io Success:`);
    console.log(`  - Price: $${ticker.price}`);
    console.log(`  - 24h Change: ${ticker.change24h}%`);
    console.log(`  - 24h Volume: $${ticker.volume24h}`);
    console.log(`  - High: $${ticker.high24h} | Low: $${ticker.low24h}`);
    console.log(`  - Provider: ${ticker.exchangeName}`);
  } catch (err: any) {
    console.error('ERROR: Direct API fetch failed:', err.message);
  }

  // Step 2: Current BTC price stored in memory (MarketDataService Cache)
  console.log('\n[3] STEP 2: CHECKING BTC PRICE VIA MARKET DATA SERVICE (MEMORY/CACHE)...');
  try {
    // Let's call getPrices to see memory behavior
    const pricesResult = await MarketDataService.getPrices(false);
    const btcFromService = pricesResult['BTC'];
    console.log(`MarketDataService getPrices(forceFresh = false) returned:`);
    console.log(`  - Price: $${btcFromService?.price}`);
    console.log(`  - 24h Change: ${btcFromService?.change24h}%`);
    console.log(`  - 24h Volume: $${btcFromService?.volume24h}`);
    console.log(`  - High: $${btcFromService?.high24h} | Low: $${btcFromService?.low24h}`);
    console.log(`  - Exchange: ${btcFromService?.exchangeName}`);
    
    // Check internal memory structure directly
    const memoryCache = (MarketDataService as any).cachedData;
    console.log(`Internal Memory Cache (MarketDataService.cachedData):`, memoryCache ? 'POPULATED' : 'NULL');
    if (memoryCache && memoryCache['BTC']) {
      console.log(`  - Cache Price: $${memoryCache['BTC'].price}`);
      console.log(`  - Cache Volume: $${memoryCache['BTC'].volume24h}`);
    }
  } catch (err: any) {
    console.error('ERROR: MarketDataService call failed:', err.message);
  }

  // Step 3: Current BTC price stored in SQLite (if any)
  console.log('\n[4] STEP 3: CHECKING BTC PRICE STORED IN SQLITE DATABASE AND API CONFIGURATIONS...');
  try {
    // Let's inspect all tables in SQLite to see if there is any cached coin price table
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all() as any[];
    console.log('Tables in SQLite:', tables.map(t => t.name).join(', '));

    console.log('\n--- API PROVIDERS IN DATABASE ---');
    const providers = db.prepare("SELECT * FROM api_providers").all() as any[];
    for (const p of providers) {
      console.log(`- Provider: "${p.provider_name}"`);
      console.log(`  Enabled: ${p.enabled}`);
      console.log(`  Status: "${p.status}"`);
      console.log(`  API Key: ${p.api_key ? 'CONTAINS_KEY_LENGTH_' + p.api_key.length : 'EMPTY'}`);
      console.log(`  API Secret: ${p.api_secret ? 'CONTAINS_SECRET_LENGTH_' + p.api_secret.length : 'EMPTY'}`);
    }

    // Look for any mention of price or BTC in any tables
    for (const table of tables) {
      try {
        const columns = db.prepare(`PRAGMA table_info(${table.name})`).all() as any[];
        const hasCoinOrPrice = columns.some(col => 
          col.name.toLowerCase().includes('price') || 
          col.name.toLowerCase().includes('coin') || 
          col.name.toLowerCase().includes('symbol')
        );
        if (hasCoinOrPrice) {
          const rowCount = (db.prepare(`SELECT COUNT(*) as count FROM ${table.name}`).get() as any).count;
          console.log(`Table "${table.name}" has relevant columns. Total rows: ${rowCount}`);
          if (rowCount > 0) {
            const sample = db.prepare(`SELECT * FROM ${table.name} LIMIT 3`).all();
            console.log(`  - Samples:`, JSON.stringify(sample, null, 2));
          }
        }
      } catch (e: any) {
        // Safe ignore
      }
    }
  } catch (err: any) {
    console.error('ERROR: SQLite check failed:', err.message);
  }

  // Step 4: Current BTC price inserted into the AI prompt
  console.log('\n[5] STEP 4 & 5: AI PROMPT BUILDER & COMPLETE PROMPT...');
  try {
    // Get live data
    const livePrices = await MarketDataService.getPrices(true);
    const coinData = livePrices['BTC'];
    
    if (!coinData) {
      throw new Error('BTC data not available from MarketDataService');
    }

    // Fetch prompt templates
    const prompts = PromptService.searchPrompts('');
    console.log(`\n--- ALL STORED TEMPLATES IN SQLITE prompt_manager ---`);
    for (const p of prompts) {
      console.log(`- Name: "${p.name}"`);
      console.log(`  Content: "${p.content}"`);
    }
    const systemPromptTemplate = prompts.find(p => p.name === 'System Prompt')?.content || '';
    const articlePromptTemplate = prompts.find(p => p.name === 'Article Prompt')?.content || '';
    
    console.log(`\n--- PROMPT TEMPLATE VARS (TO BE REPLACED) ---`);
    console.log(`coinData:`, JSON.stringify(coinData, null, 2));

    // Render variables like in AIEngineService
    const coinFullName = 'Bitcoin';
    const symbol = 'BTC';
    const community = 'hive-123456';
    const dateStr = new Date().toLocaleDateString();
    const timeStr = new Date().toLocaleTimeString();

    const templateVariables: Record<string, string> = {
      coin: coinFullName,
      symbol: symbol,
      price: `$${coinData.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      current_price: `$${coinData.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
      change24h: `${coinData.change24h >= 0 ? '+' : ''}${coinData.change24h.toFixed(2)}%`,
      change_24h: `${coinData.change24h >= 0 ? '+' : ''}${coinData.change24h.toFixed(2)}%`,
      volume: `$${coinData.volume24h.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
      volume24h: `$${coinData.volume24h.toLocaleString(undefined, { maximumFractionDigits: 0 })}`,
      high24h: `$${coinData.high24h.toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
      low24h: `$${coinData.low24h.toLocaleString(undefined, { minimumFractionDigits: 2 })}`,
      exchange: coinData.exchangeName,
      date: dateStr,
      time: timeStr,
      community: community,
      topic: 'Bitcoin Long-term Valuation Metrics',
      marketcap: coinData.marketCap ? `$${coinData.marketCap.toLocaleString()}` : 'Not Available',
      market_cap: coinData.marketCap ? `$${coinData.marketCap.toLocaleString()}` : 'Not Available'
    };

    console.log('\n--- INSERTED VALUES FOR THE AI PROMPT ---');
    console.log(`  {{coin}} -> ${templateVariables.coin}`);
    console.log(`  {{symbol}} -> ${templateVariables.symbol}`);
    console.log(`  {{price}} / {{current_price}} -> ${templateVariables.price}`);
    console.log(`  {{change24h}} / {{change_24h}} -> ${templateVariables.change24h}`);
    console.log(`  {{volume}} / {{volume24h}} -> ${templateVariables.volume}`);
    console.log(`  {{exchange}} -> ${templateVariables.exchange}`);

    const replaceVars = (tmpl: string) => {
      let text = tmpl;
      for (const [k, v] of Object.entries(templateVariables)) {
        const reg = new RegExp(`{{\\s*${k}\\s*}}`, 'gi');
        text = text.replace(reg, v);
      }
      return text;
    };

    const systemPromptBuilt = `You are a professional financial editor. Your ONLY role is to write and structure a high-quality cryptocurrency analysis article using the verified market metrics and real-time facts provided below.

=========================================
FACTUAL CONTEXT - DO NOT DEVIATE OR INVENT:
=========================================
- Target Asset: ${coinFullName} (${symbol})
- Live Price (USD): $${coinData.price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
- 24h Price Change: ${coinData.change24h >= 0 ? '+' : ''}${coinData.change24h.toFixed(2)}%
- 24h Trading Volume (USD): $${coinData.volume24h.toLocaleString(undefined, { maximumFractionDigits: 0 })}
- 24h High (USD): $${coinData.high24h.toLocaleString(undefined, { minimumFractionDigits: 2 })}
- 24h Low (USD): $${coinData.low24h.toLocaleString(undefined, { minimumFractionDigits: 2 })}
- Active Exchange Feed: ${coinData.exchangeName}
- Market Cap (USD): ${coinData.marketCap ? '$' + coinData.marketCap.toLocaleString() : 'Not Available / Do Not Guess'}
- Circulating Supply: ${coinData.circulatingSupply ? coinData.circulatingSupply.toLocaleString() : 'Not Available / Do Not Guess'}

=========================================
Prompt Template:
${replaceVars(systemPromptTemplate)}`;

    console.log('\n================================================================');
    console.log('              COMPLETE BUILT SYSTEM PROMPT SENT TO AI            ');
    console.log('================================================================');
    console.log(systemPromptBuilt);
    console.log('================================================================');

  } catch (err: any) {
    console.error('ERROR: Prompt building failed:', err.message);
  }

  console.log('\n================================================================');
  console.log('                        AUDIT COMPLETED                         ');
  console.log('================================================================');
}

runAudit();
