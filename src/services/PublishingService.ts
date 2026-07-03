/**
 * @license
 * SPDX-License-Identifier: Apache-2.5
 */

import { BlurtService } from './BlurtService.ts';
import { 
  BlurtRepository, 
  DraftsRepository, 
  PublishingHistoryRepository, 
  LogRepository 
} from '../database/repositories.ts';
import { getDatabase } from '../database/db.ts';

export class PublishingService {
  /**
   * Publishes a specific SQLite draft to a target Blurt account.
   * Includes duplicate prevention checks, system validations, and network retries.
   */
  static async publishDraft(
    draftId: number,
    accountId: number,
    community: string
  ): Promise<{ success: boolean; permlink?: string; error?: string }> {
    const db = getDatabase();

    // 1. Duplicate protection check
    try {
      const alreadyPublished = db.prepare(
        'SELECT id, username FROM publishing_history WHERE draft_id = ? AND status = \'success\''
      ).get(draftId) as { id: number; username: string } | undefined;

      if (alreadyPublished) {
        const errMsg = `Draft reuse blocked: This article draft (ID ${draftId}) has already been successfully published to @${alreadyPublished.username}. In accordance with strict crypto publishing standards, every account and publication must receive a completely fresh, unique AI article generation with fresh market data.`;
        LogRepository.addLog('warning', errMsg, 'Publishing Engine');
        return { success: false, error: errMsg };
      }
    } catch (dbErr: any) {
      console.error('Failed to perform duplicate checks:', dbErr);
    }

    // 2. Load draft and account
    const draft = DraftsRepository.getDraft(draftId);
    if (!draft) {
      const errMsg = `Failed to publish: Draft ID ${draftId} does not exist in the database.`;
      LogRepository.addLog('error', errMsg, 'Publishing Engine');
      return { success: false, error: errMsg };
    }

    const accounts = BlurtRepository.getAccounts(false); // get decrypted keys
    const account = accounts.find(a => a.id === accountId);
    if (!account) {
      const errMsg = `Failed to publish: Blurt account ID ${accountId} is missing or disabled.`;
      LogRepository.addLog('error', errMsg, 'Publishing Engine');
      return { success: false, error: errMsg };
    }

    if (!account.enabled) {
      const errMsg = `Failed to publish: Blurt account @${account.username} is currently disabled.`;
      LogRepository.addLog('error', errMsg, 'Publishing Engine');
      return { success: false, error: errMsg };
    }

    // 3. Validation: Verify connection and Posting key credentials
    LogRepository.addLog('info', `Validating credentials for @${account.username} before publishing...`, 'Publishing Engine');
    const connCheck = await BlurtService.testConnection(account.username, account.postingKey);
    if (!connCheck.success) {
      const errMsg = `Credential validation failed for @${account.username}: ${connCheck.message} (${connCheck.status})`;
      LogRepository.addLog('error', errMsg, 'Publishing Engine');
      
      // Save failed operation to history
      PublishingHistoryRepository.addRecord({
        draftId,
        accountId,
        username: account.username,
        title: draft.title,
        body: draft.body,
        tags: draft.tags,
        community,
        coverImageUrl: draft.coverImageUrl,
        status: 'failed',
        errorMessage: errMsg,
        retryCount: 0
      });

      return { success: false, error: errMsg };
    }

    // 4. Validation: Verify Target Community cache matches account subscriptions
    const communityList = account.communityCache || [];
    const communityValid = communityList.some((c: any) => c.name === community);
    
    // Default communities which are always allowed as fallbacks
    const isSpecialCommunity = community === 'blurt-195055' || community === 'crypto' || !community;

    if (!communityValid && !isSpecialCommunity) {
      const errMsg = `Target community validation failed: @${account.username} has not joined the community "${community}". Please subscribe inside Blurt first or select a different community.`;
      LogRepository.addLog('error', errMsg, 'Publishing Engine');
      
      PublishingHistoryRepository.addRecord({
        draftId,
        accountId,
        username: account.username,
        title: draft.title,
        body: draft.body,
        tags: draft.tags,
        community,
        coverImageUrl: draft.coverImageUrl,
        status: 'failed',
        errorMessage: errMsg,
        retryCount: 0
      });

      return { success: false, error: errMsg };
    }

    // 5. Publish to Blurt with automatic Retry System for transient network failures (Max 3 attempts)
    const maxRetries = 3;
    let attempt = 0;
    let publishResult: { success: boolean; permlink: string; message: string } | null = null;
    let lastErrorMsg = '';

    while (attempt < maxRetries) {
      attempt++;
      LogRepository.addLog(
        'info', 
        `Broadcasting post to Blurt blockchain for @${account.username} (Attempt ${attempt}/${maxRetries})...`, 
        'Publishing Engine',
        `Title: "${draft.title}"`
      );

      try {
        publishResult = await BlurtService.publishPost(
          account.username,
          account.postingKey,
          draft.title,
          draft.body,
          draft.tags,
          community,
          draft.coverImageUrl
        );

        if (publishResult.success) {
          break;
        } else {
          lastErrorMsg = publishResult.message;
          // Determine if we should retry
          const isNonRetryable = 
            lastErrorMsg.includes('posting key') || 
            lastErrorMsg.includes('authority') || 
            lastErrorMsg.includes('Permission Denied') ||
            lastErrorMsg.includes('community') ||
            lastErrorMsg.includes('locked');

          if (isNonRetryable) {
            LogRepository.addLog('error', `Non-retryable error encountered: ${lastErrorMsg}`, 'Publishing Engine');
            break;
          }
        }
      } catch (err: any) {
        lastErrorMsg = err.message || 'Unknown network broadcast error';
      }

      // If failed and we have retries remaining, wait before retrying (incremental delay)
      if (attempt < maxRetries) {
        const delayMs = attempt * 2000;
        LogRepository.addLog(
          'warning', 
          `Transient broadcast failure: "${lastErrorMsg}". Retrying in ${delayMs / 1000}s...`, 
          'Publishing Engine'
        );
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }

    // 6. Handle finalized result
    if (publishResult && publishResult.success) {
      const successMsg = `Successfully published "${draft.title}" to @${account.username} (Permlink: ${publishResult.permlink})!`;
      LogRepository.addLog('success', successMsg, 'Publishing Engine');

      // Update Blurt account's last publish date
      BlurtRepository.updateAccount(account.id, {
        lastPublishDate: new Date().toISOString(),
        status: 'Connected'
      });

      // Save successful operation to history
      PublishingHistoryRepository.addRecord({
        draftId,
        accountId,
        username: account.username,
        title: draft.title,
        body: draft.body,
        tags: draft.tags,
        community,
        coverImageUrl: draft.coverImageUrl,
        permlink: publishResult.permlink,
        status: 'success',
        retryCount: attempt - 1
      });

      return { success: true, permlink: publishResult.permlink };
    } else {
      const failureMsg = `Broadcasting to Blurt failed after ${attempt} attempts. Last error: ${lastErrorMsg}`;
      LogRepository.addLog('error', failureMsg, 'Publishing Engine');

      // Save failed operation to history
      PublishingHistoryRepository.addRecord({
        draftId,
        accountId,
        username: account.username,
        title: draft.title,
        body: draft.body,
        tags: draft.tags,
        community,
        coverImageUrl: draft.coverImageUrl,
        status: 'failed',
        errorMessage: failureMsg,
        retryCount: attempt - 1
      });

      return { success: false, error: failureMsg };
    }
  }
}
