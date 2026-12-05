import { SEARCH_EXCEPTION_POLICY_ID } from "../../packages/shared/src/services/search-v2.config";
import type { SearchPolicyV1 } from "../../packages/shared/src/services/search-v2.service";
import { isDeepStrictEqual } from "node:util";

export const qualificationGates = [
  "independentHeldout",
  "humanGrounding",
  "ownerAndEvidence",
  "linuxCapacity",
  "physicalIosProxy",
  "physicalAndroidProxy",
  "spokenAccessibility",
  "readerReturn",
  "legacyInstalledApi",
  "newClientOldApi",
  "mixedRollout",
  "v2Rollback",
] as const;

export interface QualifiedAuthorization {
  kind: "qualified";
  qualification: {
    artifactId: number;
    sha256: string;
    gates: Record<string, boolean>;
    metrics: {
      precision: number;
      recovery: number;
      abstention: number;
      grounding: number;
      answered: number;
    };
  };
}

export const SEARCH_RELEASE_EXCEPTION = {
  id: "search-release-2026-12-05",
  repository: "pffreitas/cosmic-dolphin",
  pullRequest: 280,
  approvedBy: "Paulo/pffreitas",
  approvedOn: "2026-12-05",
  validFrom: "2026-12-05T00:00:00.000Z",
  expiresAt: "2026-12-12T00:00:00.000Z",
  reviewedImplementation: "db52bf4ceab882d8f33d4158d7b6e94b49e6d4e0",
  policyId: SEARCH_EXCEPTION_POLICY_ID,
  reason:
    "Release with documented exceptions. Development recovery 14/20 rather than 18/20; heldout, human grounding, real attributed prose, spoken accessibility and physical device qualification gaps accepted for this release.",
  qualification: {
    status: "unqualified",
    developmentRecovery: { recovered: 14, required: 18, total: 20 },
    independentHeldout: "waived",
    humanGrounding: "waived",
    realAttributedProse: "waived",
    spokenAccessibility: "waived",
    physicalIosProxy: "waived",
    physicalAndroidProxy: "waived",
  },
} as const;

export interface DocumentedExceptionAuthorization {
  kind: "documented-exception";
  registration: typeof SEARCH_RELEASE_EXCEPTION;
  mergedSha: string;
}
export type SearchReleaseAuthorization =
  | QualifiedAuthorization
  | DocumentedExceptionAuthorization;

export function registeredException(
  id: string,
  sha: string,
  repository: string,
  now = Date.now(),
): DocumentedExceptionAuthorization {
  if (
    id !== SEARCH_RELEASE_EXCEPTION.id ||
    repository !== SEARCH_RELEASE_EXCEPTION.repository
  )
    throw new Error("Unregistered or foreign Search release exception");
  if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error("Exception commit mismatch");
  if (
    now < Date.parse(SEARCH_RELEASE_EXCEPTION.validFrom) ||
    now >= Date.parse(SEARCH_RELEASE_EXCEPTION.expiresAt)
  )
    throw new Error("Search release exception is expired or not yet approved");
  return {
    kind: "documented-exception",
    registration: SEARCH_RELEASE_EXCEPTION,
    mergedSha: sha,
  };
}

export function validateAuthorization(
  authorization: SearchReleaseAuthorization,
  policy: SearchPolicyV1,
  sha: string,
  repository: string,
  now = Date.now(),
) {
  if (authorization?.kind === "documented-exception") {
    const expected = registeredException(
      authorization.registration?.id,
      sha,
      repository,
      now,
    );
    if (
      authorization.mergedSha !== sha ||
      !isDeepStrictEqual(authorization.registration, expected.registration)
    )
      throw new Error("Search release exception binding mismatch");
    if (policy.id !== SEARCH_RELEASE_EXCEPTION.policyId)
      throw new Error("Exception policy mismatch");
    if ("qualification" in authorization)
      throw new Error("Exception cannot claim qualification");
    return;
  }
  if (authorization?.kind !== "qualified")
    throw new Error("Missing Search release authorization");
  if (policy.id === SEARCH_EXCEPTION_POLICY_ID)
    throw new Error(
      "Exception policy requires documented exception authorization",
    );
  const qualification = authorization.qualification;
  if (
    !Number.isSafeInteger(qualification?.artifactId) ||
    qualification.artifactId <= 0 ||
    !/^[0-9a-f]{64}$/.test(qualification.sha256)
  )
    throw new Error("Missing qualification artifact");
  for (const gate of qualificationGates)
    if (qualification.gates?.[gate] !== true)
      throw new Error(`Qualification gate is open: ${gate}`);
  const metrics = qualification.metrics;
  if (
    !metrics ||
    ![
      metrics.precision,
      metrics.recovery,
      metrics.abstention,
      metrics.grounding,
      metrics.answered,
    ].every(Number.isFinite) ||
    metrics.precision < 0.9 ||
    metrics.precision > 1 ||
    metrics.recovery < 18 ||
    metrics.abstention < 19 ||
    metrics.grounding < 0.95 ||
    metrics.grounding > 1 ||
    metrics.answered < 18
  )
    throw new Error("Heldout qualification does not meet the approved targets");
}

export interface GithubProvenance {
  name?: string;
  expired?: boolean;
  workflow_run?: { id?: number; head_sha?: string };
  head_sha?: string;
  head_branch?: string;
  event?: string;
  path?: string;
  status?: string;
  conclusion?: string;
  number?: number;
  merged?: boolean;
  state?: string;
  merge_commit_sha?: string;
  base?: { ref?: string; repo?: { full_name?: string } };
  head?: { repo?: { full_name?: string } };
}
export type GithubRequest = (path: string) => Promise<GithubProvenance>;

export async function validateExceptionProvenance(
  authorization: DocumentedExceptionAuthorization,
  sha: string,
  repository: string,
  github: GithubRequest,
  now = Date.now(),
) {
  registeredException(authorization.registration.id, sha, repository, now);
  const pull = await github(
    `/repos/${repository}/pulls/${SEARCH_RELEASE_EXCEPTION.pullRequest}`,
  );
  if (
    pull.number !== SEARCH_RELEASE_EXCEPTION.pullRequest ||
    pull.merged !== true ||
    pull.state !== "closed" ||
    pull.merge_commit_sha !== sha ||
    authorization.mergedSha !== sha ||
    pull.base?.ref !== "main" ||
    pull.base?.repo?.full_name !== repository ||
    pull.head?.repo?.full_name !== repository
  )
    throw new Error("Exception is not PR280's actual merged main commit");
}
