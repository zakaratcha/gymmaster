import { api } from '../../../../src/services/api/api.service';
import { splitTagsClient } from '../../../../src/services/splitTags/splitTags.client';
import type {
  AddSplitTagRequest,
  RenameSplitTagRequest,
  SplitTagsResponse,
  SplitTagUsageResponse
} from '../../../../src/services/splitTags/splitTags.models';
import { requestAsAdmin, requestAsTrainer, requestWithoutAuth } from '../requestAs';

export async function listSplitTags(clientId: string): Promise<readonly string[]> {
  const response = await requestAsAdmin<SplitTagsResponse, [string]>(splitTagsClient.list, clientId);
  return response.splitTags;
}

export async function listSplitTagsForTrainer(clientId: string): Promise<readonly string[]> {
  const response = await requestAsTrainer<SplitTagsResponse, [string]>(splitTagsClient.list, clientId);
  return response.splitTags;
}

export async function listSplitTagsWithoutAuth(clientId: string): Promise<readonly string[]> {
  const response = await requestWithoutAuth<SplitTagsResponse, [string]>(splitTagsClient.list, clientId);
  return response.splitTags;
}

export async function addSplitTag(clientId: string, tag: string): Promise<readonly string[]> {
  const response = await requestAsAdmin<SplitTagsResponse, [string, AddSplitTagRequest]>(
    splitTagsClient.add,
    clientId,
    { tag }
  );
  return response.splitTags;
}

export async function addSplitTagForTrainer(clientId: string, tag: string): Promise<readonly string[]> {
  const response = await requestAsTrainer<SplitTagsResponse, [string, AddSplitTagRequest]>(
    splitTagsClient.add,
    clientId,
    { tag }
  );
  return response.splitTags;
}

export async function renameSplitTag(clientId: string, tag: string, newTag: string): Promise<readonly string[]> {
  const response = await requestAsAdmin<SplitTagsResponse, [string, string, RenameSplitTagRequest]>(
    splitTagsClient.rename,
    clientId,
    tag,
    { tag: newTag }
  );
  return response.splitTags;
}

export async function renameSplitTagForTrainer(
  clientId: string,
  tag: string,
  newTag: string
): Promise<readonly string[]> {
  const response = await requestAsTrainer<SplitTagsResponse, [string, string, RenameSplitTagRequest]>(
    splitTagsClient.rename,
    clientId,
    tag,
    { tag: newTag }
  );
  return response.splitTags;
}

export async function deleteSplitTag(clientId: string, tag: string): Promise<readonly string[]> {
  const response = await requestAsAdmin<SplitTagsResponse, [string, string]>(splitTagsClient.remove, clientId, tag);
  return response.splitTags;
}

export async function deleteSplitTagForTrainer(clientId: string, tag: string): Promise<readonly string[]> {
  const response = await requestAsTrainer<SplitTagsResponse, [string, string]>(splitTagsClient.remove, clientId, tag);
  return response.splitTags;
}

export async function getSplitTagUsage(clientId: string, tag: string): Promise<SplitTagUsageResponse> {
  return await requestAsAdmin<SplitTagUsageResponse, [string, string]>(splitTagsClient.getUsage, clientId, tag);
}

export async function getSplitTagUsageForTrainer(clientId: string, tag: string): Promise<SplitTagUsageResponse> {
  return await requestAsTrainer<SplitTagUsageResponse, [string, string]>(splitTagsClient.getUsage, clientId, tag);
}

function getSplitTagsUrl(clientId: string): string {
  return `${api.baseUrl}/api/clients/${encodeURIComponent(clientId)}/split-tags`;
}

// Клиент API всегда передаёт параметр tag, поэтому запросы без него собираются вручную.
export async function renameSplitTagWithoutTagParam(clientId: string, newTag: string): Promise<SplitTagsResponse> {
  return await requestAsAdmin<SplitTagsResponse, [string]>(
    url => api.patch<SplitTagsResponse>(url, { tag: newTag }),
    getSplitTagsUrl(clientId)
  );
}

export async function deleteSplitTagWithoutTagParam(clientId: string): Promise<SplitTagsResponse> {
  return await requestAsAdmin<SplitTagsResponse, [string]>(
    url => api.delete<SplitTagsResponse>(url),
    getSplitTagsUrl(clientId)
  );
}

export async function getSplitTagUsageWithoutTagParam(clientId: string): Promise<SplitTagUsageResponse> {
  return await requestAsAdmin<SplitTagUsageResponse, [string]>(
    url => api.get<SplitTagUsageResponse>(url, { cache: { disabled: true } }),
    `${getSplitTagsUrl(clientId)}/usage`
  );
}
