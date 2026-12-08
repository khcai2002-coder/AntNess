export interface GitHubIssueSummary {
  number: number;
  title: string;
  state: string;
}

export interface GitHubRepoSnapshot {
  repo: string;
  name: string;
  description: string;
  defaultBranch: string;
  url: string;
  openIssues: GitHubIssueSummary[];
  openPrs: GitHubIssueSummary[];
  syncedAt: string;
}

const SLUG_PART_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,99}$/;

export function parseGitHubRepoSlug(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (/^https?:\/\//i.test(candidate) || /^github\.com\//i.test(candidate)) {
    const withProto = /^https?:\/\//i.test(candidate)
      ? candidate
      : `https://${candidate}`;
    try {
      const parsed = new URL(withProto);
      if (!/^(?:www\.)?github\.com$/i.test(parsed.hostname)) {
        return null;
      }
      const parts = parsed.pathname.split('/').filter(Boolean);
      if (parts.length < 2) return null;
      candidate = `${parts[0]}/${parts[1]}`;
    } catch {
      return null;
    }
  }

  candidate = candidate.replace(/\.git$/i, '').replace(/\/+$/, '');
  const segments = candidate.split('/');
  if (segments.length !== 2) return null;

  const [owner, repo] = segments;
  if (
    !SLUG_PART_REGEX.test(owner) ||
    !SLUG_PART_REGEX.test(repo) ||
    owner.includes('..') ||
    repo.includes('..')
  ) {
    return null;
  }
  return `${owner}/${repo}`;
}

export function parseGhAuthStatus(output: string): {
  loggedIn: boolean;
  accountLabel?: string;
} {
  const match = output.match(/Logged in to github\.com account\s+([^\s(]+)/i);
  if (match && match[1]) {
    return { loggedIn: true, accountLabel: match[1] };
  }
  if (/Logged in to github\.com/i.test(output)) {
    return { loggedIn: true };
  }
  return { loggedIn: false };
}

export function formatRepoSnapshotMarkdown(snapshot: GitHubRepoSnapshot): string {
  const lines: string[] = [
    `# GitHub Repository: ${snapshot.repo}`,
    '',
    `- **URL:** ${snapshot.url}`,
    `- **Default Branch:** \`${snapshot.defaultBranch || 'main'}\``,
    `- **Synced At:** ${snapshot.syncedAt}`,
  ];
  if (snapshot.description) {
    lines.push(`- **Description:** ${snapshot.description}`);
  }
  lines.push('');

  lines.push(`## Open Pull Requests (${snapshot.openPrs.length})`);
  if (snapshot.openPrs.length === 0) {
    lines.push('- None');
  } else {
    for (const pr of snapshot.openPrs) {
      lines.push(`- #${pr.number} ${pr.title}`);
    }
  }
  lines.push('');

  lines.push(`## Open Issues (${snapshot.openIssues.length})`);
  if (snapshot.openIssues.length === 0) {
    lines.push('- None');
  } else {
    for (const issue of snapshot.openIssues) {
      lines.push(`- #${issue.number} ${issue.title}`);
    }
  }

  return lines.join('\n');
}
