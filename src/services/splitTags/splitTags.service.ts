import { splitTagsClient } from './splitTags.client';
import type { SplitTagUsageResponse } from './splitTags.models';

export async function listSplitTags(clientId: string): Promise<readonly string[]> {
  const response = await splitTagsClient.list(clientId);
  return response.splitTags;
}

export async function addSplitTag(clientId: string, tag: string): Promise<readonly string[]> {
  const response = await splitTagsClient.add(clientId, { tag });
  return response.splitTags;
}

export async function renameSplitTag(clientId: string, tag: string, newTag: string): Promise<readonly string[]> {
  const response = await splitTagsClient.rename(clientId, tag, { tag: newTag });
  return response.splitTags;
}

export async function deleteSplitTag(clientId: string, tag: string): Promise<readonly string[]> {
  const response = await splitTagsClient.remove(clientId, tag);
  return response.splitTags;
}

export async function getSplitTagUsage(clientId: string, tag: string): Promise<SplitTagUsageResponse> {
  return await splitTagsClient.getUsage(clientId, tag);
}
