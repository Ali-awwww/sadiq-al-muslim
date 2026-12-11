import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * 160 — the same invariant the CI guard step enforces, as a unit test:
 * the version must be identical in package.json, updateCheck.ts
 * (CURRENT_VERSION), android/app/build.gradle (versionName), and every
 * vX.Y.Z mention in the release workflow; every versionCode mention in
 * the workflow must equal build.gradle's versionCode. The expected
 * version is read from package.json (never hardcoded here), so this
 * test fails on drift, not on a bump.
 */
function read(rel: string): string {
  return readFileSync(join(process.cwd(), rel), 'utf8');
}

describe('160 - version consistency (CURRENT_VERSION guard)', () => {
  it('package.json, CURRENT_VERSION, build.gradle and the workflow agree', () => {
    const pkgVersion = (JSON.parse(read('package.json')) as { version: string }).version;
    expect(pkgVersion).toMatch(/^\d+\.\d+\.\d+$/);

    const currentMatch = read('src/lib/updateCheck.ts').match(
      /CURRENT_VERSION\s*=\s*'([^']+)'/
    );
    expect(currentMatch?.[1]).toBe(pkgVersion);

    const gradle = read('android/app/build.gradle');
    const gradleName = gradle.match(/versionName\s*"([^"]+)"/)?.[1];
    expect(gradleName).toBe(pkgVersion);
    const gradleCode = gradle.match(/versionCode\s+(\d+)/)?.[1];
    expect(gradleCode).toMatch(/^\d+$/);

    const workflow = read('.github/workflows/android-release.yml');
    const workflowVersions = [...new Set(workflow.match(/v\d+\.\d+\.\d+/g) ?? [])];
    expect(workflowVersions.length).toBeGreaterThan(0);
    for (const v of workflowVersions) {
      expect(v).toBe(`v${pkgVersion}`);
    }
    // B6: the versionCode literal lives in RELEASE_NOTES.md (single
    // source of the notes); the workflow guard greps both files.
    const notes = read('RELEASE_NOTES.md');
    const workflowCodes = [
      ...new Set(
        [...(workflow.match(/versionCode \d+/g) ?? []), ...(notes.match(/versionCode \d+/g) ?? [])]
      ),
    ];
    expect(workflowCodes.length).toBeGreaterThan(0);
    for (const c of workflowCodes) {
      expect(c).toBe(`versionCode ${gradleCode}`);
    }

    // The guard step itself must exist in the workflow.
    expect(workflow).toContain('Verify version consistency (CURRENT_VERSION guard)');
    // The push trigger must cover tests (item 173).
    expect(workflow).toContain("'tests/**'");
  });
});
