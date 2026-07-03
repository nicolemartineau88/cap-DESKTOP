/**
 * @license
 * SPDX-License-Identifier: Apache-2.5
 */

import { 
  SchedulerRepository, 
  BlurtRepository, 
  PublishingQueueRepository, 
  LogRepository, 
  TopicRepository 
} from '../database/repositories.ts';
import { AIEngineService } from './AIEngineService.ts';
import { PublishingService } from './PublishingService.ts';
import { MarketDataService } from './MarketDataService.ts';
import { getDatabase } from '../database/db.ts';

export class SchedulerEngine {
  private static timer: NodeJS.Timeout | null = null;
  private static isProcessing = false;

  /**
   * Initializes and starts the background Scheduler check cycle (runs every 30 seconds).
   */
  static start() {
    if (this.timer) return;

    LogRepository.addLog('info', 'Starting background Scheduler Engine daemon...', 'Scheduler Engine');
    
    // Check cycle runs every 30 seconds
    this.timer = setInterval(() => {
      this.checkAndProcess().catch(err => {
        console.error('Scheduler Engine error in check cycle:', err);
        LogRepository.addLog('error', `Daemon crash prevented: ${err.message}`, 'Scheduler Engine');
      });
    }, 30000);

    // Run once immediately on startup
    this.checkAndProcess().catch(console.error);
  }

  /**
   * Stops the background Scheduler check cycle.
   */
  static stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
      LogRepository.addLog('info', 'Background Scheduler Engine daemon stopped.', 'Scheduler Engine');
    }
  }

  /**
   * Core execution loop.
   */
  private static async checkAndProcess() {
    if (this.isProcessing) return;
    this.isProcessing = true;

    try {
      const settings = SchedulerRepository.getSettings();
      if (!settings.autoPublishEnabled) {
        this.isProcessing = false;
        return;
      }

      const db = getDatabase();
      const now = new Date();

      // 1. Process active queue items that are scheduled to run now
      const queue = PublishingQueueRepository.getQueue();
      const dueItem = queue.find(item => 
        (item.status === 'queued' || item.status === 'retry') && 
        new Date(item.scheduledTime) <= now
      );

      if (dueItem) {
        await this.processQueueItem(dueItem);
        this.isProcessing = false;
        return;
      }

      // 2. If no items are currently due, check if we need to schedule a new stagger run
      const hasActiveQueue = queue.some(item => item.status === 'queued' || item.status === 'processing');
      
      const nextPublishTime = settings.nextPublishTime ? new Date(settings.nextPublishTime) : null;
      const isTimeForNewRun = !nextPublishTime || nextPublishTime <= now;

      if (!hasActiveQueue && isTimeForNewRun) {
        await this.generateStaggeredQueue(settings);
      }
    } catch (err: any) {
      console.error('Scheduler main loop error:', err);
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Detects the currency/coin symbol from topic title, or falls back to standard default
   */
  private static detectCoinFromTopic(topicTitle: string, defaultCoin: string): string {
    const titleUpper = topicTitle.toUpperCase();
    const knownCoins = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'ADA', 'TRX', 'AVAX', 'LINK'];
    for (const coin of knownCoins) {
      if (titleUpper.includes(coin)) return coin;
    }
    if (titleUpper.includes('BITCOIN')) return 'BTC';
    if (titleUpper.includes('ETHEREUM')) return 'ETH';
    if (titleUpper.includes('SOLANA')) return 'SOL';
    return defaultCoin;
  }

  /**
   * Populates the queue with staggered publication runs for each enabled Blurt account.
   */
  private static async generateStaggeredQueue(settings: any) {
    const enabledAccounts = BlurtRepository.getAccounts(false).filter(acc => acc.enabled);
    if (enabledAccounts.length === 0) {
      LogRepository.addLog(
        'warning', 
        'Scheduler Standby: No active (enabled) Blurt account profiles found in database. Automated queue composition skipped.', 
        'Scheduler Engine'
      );
      
      // Postpone next check by 15 minutes to avoid log clutter
      const postponeTime = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      SchedulerRepository.updateSettings({ nextPublishTime: postponeTime });
      return;
    }

    // Get uncompleted topics from Topic Manager
    let availableTopics = TopicRepository.getTopics().filter(t => !t.completed);
    if (availableTopics.length === 0) {
      // Automatic recycling of topics if all are completed at start
      TopicRepository.resetCompleted();
      availableTopics = TopicRepository.getTopics();
      LogRepository.addLog('info', 'All topics were completed. Recycled completion state for new cycle.', 'Scheduler Engine');
    }

    if (availableTopics.length === 0) {
      LogRepository.addLog(
        'warning', 
        'Scheduler Standby: No topics found in Topic Manager. Please add topics first.', 
        'Scheduler Engine'
      );
      const postponeTime = new Date(Date.now() + 15 * 60 * 1000).toISOString();
      SchedulerRepository.updateSettings({ nextPublishTime: postponeTime });
      return;
    }

    const coins = settings.targetCoins
      .split(',')
      .map((c: string) => c.trim().toUpperCase())
      .filter(Boolean);

    if (coins.length === 0) {
      coins.push('BTC');
    }

    const delayMinutes = settings.delayBetweenAccounts || 40; // Default 40 minutes per specs
    const intervalHours = settings.intervalHours || 4;
    const now = new Date();

    LogRepository.addLog(
      'info', 
      `Scheduler triggering automated queue generation: ${enabledAccounts.length} profiles, staggered by ${delayMinutes} minutes...`, 
      'Scheduler Engine'
    );

    const topicsToUse = [...availableTopics];
    let topicIndex = 0;

    // Stagger queue insertion
    for (let i = 0; i < enabledAccounts.length; i++) {
      const account = enabledAccounts[i];
      
      if (topicIndex >= topicsToUse.length) {
        // Recycle topics in the same loop if there are more accounts than available topics
        TopicRepository.resetCompleted();
        const fresh = TopicRepository.getTopics();
        topicsToUse.push(...fresh);
      }

      const topic = topicsToUse[topicIndex++];
      const coin = this.detectCoinFromTopic(topic.title, coins[i % coins.length]);
      const scheduledTime = new Date(now.getTime() + i * delayMinutes * 60 * 1000).toISOString();
      
      // Use cached community or default fallback community
      const targetCommunity = account.communityCache?.[0]?.name || 'blurt-195055';

      PublishingQueueRepository.addQueueItem({
        accountId: account.id,
        username: account.username,
        community: targetCommunity,
        coinSymbol: coin,
        topicId: topic.id,
        status: 'queued',
        scheduledTime,
        attempts: 0
      });

      LogRepository.addLog(
        'info', 
        `Queued publication for @${account.username}: Topic = "${topic.title}", Coin = ${coin}, Community = ${targetCommunity}, ETA = ${new Date(scheduledTime).toLocaleTimeString()}`, 
        'Scheduler Engine'
      );
    }

    // Update next publish run time
    const nextRunTime = new Date(now.getTime() + intervalHours * 60 * 60 * 1000).toISOString();
    SchedulerRepository.updateSettings({ 
      nextPublishTime: nextRunTime,
      status: 'active'
    });

    LogRepository.addLog(
      'success', 
      `Automated scheduler cycle initiated. Next staggering session scheduled for ${new Date(nextRunTime).toLocaleString()}`, 
      'Scheduler Engine'
    );
  }

  /**
   * Checks if the active queue has fully finished and stops/resets the engine with stats.
   */
  private static async checkCycleCompletion() {
    const queue = PublishingQueueRepository.getQueue();
    const activeItems = queue.filter(item => item.status === 'queued' || item.status === 'processing' || item.status === 'retry');
    
    if (activeItems.length === 0) {
      const completedItems = queue.filter(item => item.status === 'completed');
      const failedItems = queue.filter(item => item.status === 'failed');

      // Stop engine automatically
      SchedulerRepository.updateSettings({
        autoPublishEnabled: 0,
        status: 'completed'
      });

      // Log statistics
      LogRepository.addLog(
        'success',
        `🏆 PUBLISHING CYCLE COMPLETED! Statistics summary:
        • Total accounts in cycle: ${queue.length}
        • Successfully published: ${completedItems.length}
        • Failed publications: ${failedItems.length}
        
        The publishing engine has stopped automatically. You can review the logs above and manually restart when ready.`,
        'Scheduler Engine'
      );

      // Reset topics completed state for the next cycle
      TopicRepository.resetCompleted();
      LogRepository.addLog('info', 'Topics completed states have been auto-reset for the next cycle.', 'Scheduler Engine');
    }
  }

  /**
   * Executes a single queue item: AI article generation -> Blurt publishing -> History logging.
   */
  private static async processQueueItem(item: any) {
    LogRepository.addLog(
      'info', 
      `Scheduler processing queue item #${item.id}: @${item.username} publishing ${item.coinSymbol} analysis...`, 
      'Scheduler Engine'
    );

    // Mark as processing
    PublishingQueueRepository.updateQueueItemStatus(item.id, 'processing');

    try {
      // 1. Fetch Topic details if associated
      let topic: any = undefined;
      if (item.topicId) {
        topic = TopicRepository.getTopicById(item.topicId) || undefined;
      }

      // Fetch fresh, live market data for the target coin
      let liveMarketData: any = null;
      try {
        const prices = await MarketDataService.getPrices(true); // force fresh live data
        liveMarketData = prices[item.coinSymbol];
      } catch (marketErr: any) {
        throw new Error(`Market data is unavailable: ${marketErr.message}`);
      }

      if (!liveMarketData || !liveMarketData.price || liveMarketData.price <= 0) {
        throw new Error(`Live market data for ${item.coinSymbol} is currently unavailable. Queue processing cancelled to prevent old/incorrect prices.`);
      }

      // 2. Generate unique AI article dynamically (guarantees fresh data and uniqueness)
      LogRepository.addLog(
        'info', 
        `[Queue #${item.id}] Initiating fresh market analysis and AI copywrite for ${item.coinSymbol}${topic ? ` under topic "${topic.title}"` : ''} using live verified market object...`, 
        'Scheduler Engine'
      );
      
      const generationResult = await AIEngineService.generateArticle(
        item.coinSymbol, 
        item.community || 'blurt-195055', 
        (step) => {
          console.log(`[Queue #${item.id}] [Gen ${step.progress}%]: ${step.message}`);
        },
        liveMarketData,
        topic
      );

      if (!generationResult || !generationResult.id) {
        throw new Error('AI Engine failed to generate article draft.');
      }

      // 3. Publish to Blurt.blog
      LogRepository.addLog('info', `[Queue #${item.id}] AI Generation complete (Draft ID ${generationResult.id}). Broadcasting to Blurt...`, 'Scheduler Engine');
      
      const publishResult = await PublishingService.publishDraft(
        generationResult.id,
        item.accountId,
        item.community
      );

      if (publishResult.success) {
        PublishingQueueRepository.updateQueueItemStatus(
          item.id, 
          'completed', 
          null, 
          publishResult.permlink, 
          item.attempts + 1
        );

        // Mark topic as completed
        if (item.topicId) {
          TopicRepository.updateTopic(item.topicId, { completed: 1 });
        }

        LogRepository.addLog(
          'success', 
          `[Queue #${item.id}] Staggered automated publication completed successfully for @${item.username}! (Permlink: ${publishResult.permlink})`, 
          'Scheduler Engine'
        );

        // Check cycle completion
        await this.checkCycleCompletion();
      } else {
        throw new Error(publishResult.error || 'Broadcasting failed.');
      }

    } catch (error: any) {
      const errorMsg = error.message || 'Unknown queue execution error';
      const attempts = item.attempts + 1;
      const isRetryable = !errorMsg.includes('posting key') && 
                          !errorMsg.includes('authority') && 
                          !errorMsg.includes('Permission Denied') && 
                          !errorMsg.includes('community');

      if (isRetryable && attempts < 3) {
        // Schedule next retry 5 minutes from now
        const retryTime = new Date(Date.now() + 5 * 60 * 1000).toISOString();
        
        const db = getDatabase();
        db.prepare('UPDATE publishing_queue SET status = \'queued\', scheduled_time = ?, attempts = ?, last_error = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
          .run(retryTime, attempts, errorMsg, item.id);

        LogRepository.addLog(
          'warning', 
          `[Queue #${item.id}] Staggered publication failed: "${errorMsg}". Retrying in 5 minutes (Attempt ${attempts}/3)...`, 
          'Scheduler Engine'
        );
      } else {
        // Mark as fully failed
        PublishingQueueRepository.updateQueueItemStatus(item.id, 'failed', errorMsg, null, attempts);
        LogRepository.addLog(
          'error', 
          `[Queue #${item.id}] Staggered publication failed permanently after ${attempts} attempts: "${errorMsg}"`, 
          'Scheduler Engine'
        );

        // Check cycle completion
        await this.checkCycleCompletion();
      }
    }
  }
}
