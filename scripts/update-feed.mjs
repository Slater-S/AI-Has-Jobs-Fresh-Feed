import fs from 'node:fs';
import path from 'node:path';

const MCP_URL = 'https://aihasjobs.com/mcp';

async function callMcpTool(name, args) {
  const res = await fetch(MCP_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: { name, arguments: args },
    }),
  });
  if (!res.ok) throw new Error(`MCP ${name} failed with HTTP ${res.status}`);
  const json = await res.json();
  const text = json?.result?.content?.[0]?.text;
  if (!text) throw new Error(`MCP ${name} returned empty content`);
  return JSON.parse(text);
}

function escCell(value) {
  return String(value ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function formatDate(iso) {
  if (!iso) return '';
  return String(iso).slice(0, 10);
}

function renderJobTable(jobs) {
  if (!jobs || jobs.length === 0) return '_No live listings right now._\n';
  const rows = [
    '| Role | Company | Location | Mode | Salary | Posted |',
    '| :--- | :--- | :--- | :--- | :--- | :--- |',
  ];
  for (const j of jobs) {
    rows.push(
      `| [${escCell(j.title)}](${j.url}) | ${escCell(j.company)} | ${escCell(j.location)} | ${escCell(j.workMode)} | ${escCell(j.salary || 'Not listed')} | ${formatDate(j.postedAt)} |`,
    );
  }
  return rows.join('\n') + '\n';
}

async function main() {
  const [insightsAll, freshApplied, freshBusiness, freshInfra, freshRemote, topSalary] =
    await Promise.all([
      callMcpTool('get_hiring_insights', { track: 'all' }),
      callMcpTool('search_ai_jobs', { track: 'applied-ai', sort: 'freshest', limit: 10 }),
      callMcpTool('search_ai_jobs', { track: 'business-ai', sort: 'freshest', limit: 10 }),
      callMcpTool('search_ai_jobs', { track: 'ai-infrastructure', sort: 'freshest', limit: 10 }),
      callMcpTool('search_ai_jobs', { workMode: 'remote', sort: 'freshest', limit: 10 }),
      callMcpTool('search_ai_jobs', { salaryOnly: true, sort: 'salary', limit: 10 }),
    ]);

  const stats = insightsAll.insights;
  const updatedUtc = new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

  const md = `# AI Has Jobs: Daily Fresh Jobs in AI Feed

Live jobs in AI pulled straight from **verified employer ATS boards** (Ashby, Greenhouse, and Lever). Every Apply button links directly to the employer's official posting with zero signup wall and zero display ads.

- **Browse & search all roles:** [aihasjobs.com](https://aihasjobs.com)
- **Remote jobs in AI (hybrid filtered out):** [aihasjobs.com/remote-ai-jobs](https://aihasjobs.com/remote-ai-jobs)
- **Highest listed salaries in AI:** [aihasjobs.com/ai-salaries](https://aihasjobs.com/ai-salaries)
- **RSS feeds:** [All Jobs](https://aihasjobs.com/rss/all.xml) · [Applied AI](https://aihasjobs.com/rss/applied-ai.xml) · [Business & Governance](https://aihasjobs.com/rss/business-ai.xml) · [AI Infrastructure](https://aihasjobs.com/rss/ai-infrastructure.xml)
- **Remote MCP server (Claude / Cursor / ChatGPT):** \`https://aihasjobs.com/mcp\`

_Last auto-updated: ${updatedUtc}_

---

## Live Market Snapshot (Roles Posted in Last 90 Days)

| Metric | Live Count |
| :--- | :--- |
| Live jobs in AI | **${stats.totalDirect.toLocaleString('en-US')}** |
| New in last 7 days | **${stats.fresh7d.toLocaleString('en-US')}** |
| Verified salary listed | **${stats.salaryListedCount.toLocaleString('en-US')} (${stats.salaryListedPct}%)** |
| Verified remote | **${stats.remoteCount.toLocaleString('en-US')} (${stats.remotePct}%)** |
| Hybrid / On-site | **${stats.hybridPct}% hybrid / ${stats.onsitePct}% on-site** |
| Open 30+ days | **${stats.open30PlusCount.toLocaleString('en-US')} (${stats.open30PlusPct}%)** |

---

## Fresh Applied & Agentic AI Roles
[Browse all Applied AI roles on AIHasJobs.com](https://aihasjobs.com/applied-ai)

${renderJobTable(freshApplied.jobs)}

## Fresh Business, Product & Governance AI Roles
[Browse all Business & Governance roles on AIHasJobs.com](https://aihasjobs.com/business-ai)

${renderJobTable(freshBusiness.jobs)}

## Fresh AI Data Centers & Infrastructure Roles
[Browse all AI Infrastructure roles on AIHasJobs.com](https://aihasjobs.com/ai-infrastructure)

${renderJobTable(freshInfra.jobs)}

## Fresh Remote Jobs in AI
[Browse all remote jobs in AI on AIHasJobs.com](https://aihasjobs.com/remote-ai-jobs)

${renderJobTable(freshRemote.jobs)}

## Top Listed Salaries in AI
[Browse all salary-listed roles on AIHasJobs.com](https://aihasjobs.com/ai-salaries)

${renderJobTable(topSalary.jobs)}

---

## Query Live Jobs From Claude, Cursor, or Any MCP Client

Add the read-only remote MCP server to your MCP client config:

\`\`\`json
{
  "mcpServers": {
    "aihasjobs": {
      "url": "https://aihasjobs.com/mcp"
    }
  }
}
\`\`\`

Star this repo to track daily updates, or subscribe to the free Thursday job digest at [aihasjobs.com](https://aihasjobs.com/#digest).
`;

  fs.writeFileSync(path.resolve(process.cwd(), 'README.md'), md, 'utf8');
  console.log(`Updated README.md (${stats.totalDirect} live roles, ${stats.fresh7d} new in 7d).`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
