import { getStore } from '@edgeone/pages-blob';
import { handleReplyJob } from '../_lib/reply-job-core.js';

export function onRequest(context) {
  return handleReplyJob(context, {
    getStore: () => getStore({
      name: 'snowfall-reply-jobs',
      consistency: 'strong'
    })
  });
}
