export type SplitTagsResponse = {
  readonly splitTags: readonly string[];
};

export type AddSplitTagRequest = {
  readonly tag: string;
};

export type RenameSplitTagRequest = {
  readonly tag: string;
};

export type SplitTagUsageResponse = {
  readonly planCount: number;
  readonly workoutSessionCount: number;
};
