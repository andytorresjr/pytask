#!/usr/bin/env node
/**
 * Build Your Own Command-Line Tool — pytask
 * A feature-rich task manager CLI built from scratch in Node.js.
 *
 * Commands:
 *   pytask add     <title> [--priority high|med|low] [--due YYYY-MM-DD] [--tag t]
 *   pytask list    [--all] [--priority <p>] [--tag <t>] [--sort due|priority|created]
 *   pytask done    <id>
 *   pytask delete  <id>
 *   pytask edit    <id> [--title t] [--priority p] [--due d] [--tag t]
 *   pytask search  <query>
 *   pytask stats
 *   pytask export  [--format json|csv|md]
 *   pytask import  <file>
 *
 * Features:
 *   - Persistent JSON storage (~/.pytasks.json)
 *   - Colored output (no external deps)
 *   - Argument parser built from scratch
 *   - Table formatting
 *   - Priority system (high/med/low with colors)
 *   - Due date tracking + overdue detection
 *   - Tags / labels
 *   - Statistics dashboard
 *   - Export to JSON, CSV, Markdown
 *   - Import from JSON file
 */

'use strict';

const fs   = require('fs');
const path = require('path');
const os   = require('os');

// ══════════════════════════════════════════════════════════════════
// COLORS  (no chalk dependency)
// ══════════════════════════════════════════════════════════════════

const C = {
  reset:  '\x1b[0m',
  bold:   '\x1b[1m',
  dim:    '\x1b[2m',
  red:    '\x1b[31m',
  green:  '\x1b[32m',
  yellow: '\x1b[33m',
  blue:   '\x1b[34m',
  magenta:'\x1b[35m',
  cyan:   '\x1b[36m',
  white:  '\x1b[37m',
  bgRed:  '\x1b[41m',
  bgGreen:'\x1b[42m',
};

const color = (str, ...codes) => codes.join('') + str + C.reset;
const bold  = s => color(s, C.bold);
const dim   = s => color(s, C.dim);
const red   = s => color(s, C.red);
const green = s => color(s, C.green);
const yellow= s => color(s, C.yellow);
const blue  = s => color(s, C.blue);
const cyan  = s => color(s, C.cyan);
const mag   = s => color(s, C.magenta);

const PRIORITY_COLOR = { high: red, med: yellow, low: green };
const PRIORITY_ORDER = { high: 0, med: 1, low: 2 };


// ══════════════════════════════════════════════════════════════════
// STORAGE
// ══════════════════════════════════════════════════════════════════

const STORE_PATH = process.env.PYTASK_FILE
  || path.join(os.homedir(), '.pytasks.json');

function loadStore() {
  try {
    return JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
  } catch {
    return { tasks: [], nextId: 1 };
  }
}

function saveStore(store) {
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf8');
}


// ══════════════════════════════════════════════════════════════════
// ARGUMENT PARSER  (built from scratch — no commander/yargs)
// ══════════════════════════════════════════════════════════════════

function parseArgs(argv) {
  const args    = argv.slice(2);
  const result  = { command: null, positional: [], flags: {} };

  if (!args.length) {
    result.command = 'help';
    return result;
  }

  result.command = args[0];
  let i = 1;
  while (i < args.length) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      const key = arg.slice(2);
      const next = args[i + 1];
      if (!next || next.startsWith('--')) {
        result.flags[key] = true;
        i++;
      } else {
        result.flags[key] = next;
        i += 2;
      }
    } else if (arg.startsWith('-')) {
      const key = arg.slice(1);
      const next = args[i + 1];
      if (!next || next.startsWith('-')) {
        result.flags[key] = true;
        i++;
      } else {
        result.flags[key] = next;
        i += 2;
      }
    } else {
      result.positional.push(arg);
      i++;
    }
  }
  return result;
}


// ══════════════════════════════════════════════════════════════════
// TABLE FORMATTER
// ══════════════════════════════════════════════════════════════════

function formatTable(rows, headers) {
  const cols = headers.length;
  const widths = headers.map((h, i) => {
    // Strip ANSI for width calculation
    const maxDataWidth = Math.max(...rows.map(r => stripAnsi(String(r[i] || '')).length));
    return Math.max(stripAnsi(h).length, maxDataWidth);
  });

  const sep  = '─'.repeat(widths.reduce((a, w) => a + w + 3, 1));
  const row  = (cells) => '│ ' + cells.map((c, i) => padAnsi(c, widths[i])).join(' │ ') + ' │';

  const lines = [
    '┌' + sep.replace(/─/g, '─').replace(/^─/, '─') + '┐',
    row(headers.map(h => bold(h))),
    '├' + sep + '┤',
    ...rows.map(r => row(r)),
    '└' + sep + '┘',
  ];
  return lines.join('\n');
}

function stripAnsi(s) {
  return s.replace(/\x1b\[[0-9;]*m/g, '');
}

function padAnsi(s, width) {
  const visible = stripAnsi(String(s)).length;
  return s + ' '.repeat(Math.max(0, width - visible));
}


// ══════════════════════════════════════════════════════════════════
// DATE HELPERS
// ══════════════════════════════════════════════════════════════════

function today() {
  return new Date().toISOString().slice(0, 10);
}

function formatDue(due) {
  if (!due) return dim('—');
  const d = new Date(due + 'T00:00:00');
  const t = new Date();
  t.setHours(0, 0, 0, 0);
  const diff = Math.round((d - t) / 86400000);
  if (diff < 0)  return red(`${due} (${Math.abs(diff)}d overdue)`);
  if (diff === 0) return yellow(`${due} (today!)`);
  if (diff <= 3)  return yellow(`${due} (in ${diff}d)`);
  return due;
}


// ══════════════════════════════════════════════════════════════════
// COMMANDS
// ══════════════════════════════════════════════════════════════════

function cmdAdd(positional, flags, store) {
  const title    = positional.join(' ');
  if (!title.trim()) { console.log(red('Error: title is required')); return; }

  const priority = flags.priority || flags.p || 'med';
  if (!['high','med','low'].includes(priority)) {
    console.log(red(`Invalid priority: ${priority}. Use: high, med, low`));
    return;
  }
  const due  = flags.due || flags.d || null;
  const tags = (flags.tag || flags.t || '').split(',').filter(Boolean);

  const task = {
    id:       store.nextId++,
    title,
    priority,
    due,
    tags,
    done:     false,
    created:  new Date().toISOString(),
    updated:  new Date().toISOString(),
  };
  store.tasks.push(task);
  saveStore(store);
  console.log(green(`✓ Added task #${task.id}: `) + bold(title));
}

function cmdList(flags, store) {
  let tasks = store.tasks;

  // Filter
  if (!flags.all && !flags.a) tasks = tasks.filter(t => !t.done);
  if (flags.priority || flags.p) {
    const p = flags.priority || flags.p;
    tasks = tasks.filter(t => t.priority === p);
  }
  if (flags.tag || flags.t) {
    const tag = flags.tag || flags.t;
    tasks = tasks.filter(t => t.tags.includes(tag));
  }

  // Sort
  const sortBy = flags.sort || flags.s || 'created';
  tasks = [...tasks].sort((a, b) => {
    if (sortBy === 'priority') return PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
    if (sortBy === 'due') {
      if (!a.due && !b.due) return 0;
      if (!a.due) return 1;
      if (!b.due) return -1;
      return a.due.localeCompare(b.due);
    }
    return new Date(a.created) - new Date(b.created);
  });

  if (!tasks.length) {
    console.log(dim('No tasks found.'));
    return;
  }

  const rows = tasks.map(t => {
    const pColor = PRIORITY_COLOR[t.priority] || (s => s);
    const titleStr = t.done ? dim('✓ ' + t.title) : t.title;
    return [
      String(t.id),
      titleStr,
      pColor(t.priority.toUpperCase()),
      formatDue(t.due),
      t.tags.length ? mag(t.tags.join(', ')) : dim('—'),
      t.done ? green('done') : blue('open'),
    ];
  });

  console.log(formatTable(rows, ['ID', 'Title', 'Priority', 'Due', 'Tags', 'Status']));
  console.log(dim(`  ${tasks.length} task(s)`));
}

function cmdDone(id, store) {
  const task = store.tasks.find(t => t.id === id);
  if (!task) { console.log(red(`Task #${id} not found`)); return; }
  if (task.done) { console.log(yellow(`Task #${id} is already done`)); return; }
  task.done    = true;
  task.updated = new Date().toISOString();
  saveStore(store);
  console.log(green(`✓ Marked task #${id} as done: `) + bold(task.title));
}

function cmdDelete(id, store) {
  const idx = store.tasks.findIndex(t => t.id === id);
  if (idx < 0) { console.log(red(`Task #${id} not found`)); return; }
  const [task] = store.tasks.splice(idx, 1);
  saveStore(store);
  console.log(yellow(`🗑  Deleted task #${id}: `) + task.title);
}

function cmdEdit(id, flags, store) {
  const task = store.tasks.find(t => t.id === id);
  if (!task) { console.log(red(`Task #${id} not found`)); return; }
  if (flags.title) task.title = flags.title;
  if (flags.priority || flags.p) task.priority = flags.priority || flags.p;
  if (flags.due || flags.d) task.due = flags.due || flags.d;
  if (flags.tag || flags.t) task.tags = (flags.tag || flags.t).split(',').filter(Boolean);
  task.updated = new Date().toISOString();
  saveStore(store);
  console.log(blue(`✎  Updated task #${id}`));
}

function cmdSearch(query, store) {
  const q = query.toLowerCase();
  const results = store.tasks.filter(t =>
    t.title.toLowerCase().includes(q) ||
    t.tags.some(tag => tag.toLowerCase().includes(q))
  );
  if (!results.length) { console.log(dim(`No results for "${query}"`)); return; }

  const rows = results.map(t => {
    // Highlight match
    const re = new RegExp(`(${query})`, 'gi');
    const title = t.title.replace(re, yellow('$1'));
    const pColor = PRIORITY_COLOR[t.priority] || (s => s);
    return [String(t.id), title, pColor(t.priority), t.done ? green('done') : blue('open')];
  });
  console.log(formatTable(rows, ['ID', 'Title', 'Priority', 'Status']));
}

function cmdStats(store) {
  const total   = store.tasks.length;
  const done    = store.tasks.filter(t => t.done).length;
  const open    = total - done;
  const overdue = store.tasks.filter(t => !t.done && t.due && t.due < today()).length;
  const byPri   = { high: 0, med: 0, low: 0 };
  store.tasks.forEach(t => { byPri[t.priority] = (byPri[t.priority] || 0) + 1; });

  const pct = total ? Math.round(done / total * 100) : 0;
  const bar = '█'.repeat(Math.round(pct / 5)) + '░'.repeat(20 - Math.round(pct / 5));

  console.log(bold('\n📊 Task Statistics\n'));
  console.log(`  Total:    ${bold(total)}`);
  console.log(`  Done:     ${green(done)}  (${pct}%)`);
  console.log(`  Open:     ${blue(open)}`);
  console.log(`  Overdue:  ${overdue > 0 ? red(overdue) : green(overdue)}`);
  console.log(`\n  Progress: [${green(bar)}] ${pct}%`);
  console.log(`\n  By Priority:`);
  console.log(`    ${red('HIGH')}: ${byPri.high}   ${yellow('MED')}: ${byPri.med}   ${green('LOW')}: ${byPri.low}`);

  // Tags summary
  const tagCounts = {};
  store.tasks.forEach(t => t.tags.forEach(tag => { tagCounts[tag] = (tagCounts[tag] || 0) + 1; }));
  if (Object.keys(tagCounts).length) {
    console.log(`\n  Tags: ${Object.entries(tagCounts).map(([t,n]) => `${mag(t)}(${n})`).join(', ')}`);
  }
  console.log();
}

function cmdExport(flags, store) {
  const fmt = flags.format || flags.f || 'json';
  let output;
  if (fmt === 'json') {
    output = JSON.stringify(store.tasks, null, 2);
  } else if (fmt === 'csv') {
    const headers = 'id,title,priority,due,tags,done,created';
    const rows = store.tasks.map(t =>
      [t.id, `"${t.title}"`, t.priority, t.due || '', t.tags.join(';'), t.done, t.created].join(',')
    );
    output = [headers, ...rows].join('\n');
  } else if (fmt === 'md') {
    const headers = '| ID | Title | Priority | Due | Tags | Status |';
    const sep     = '|----|-------|----------|-----|------|--------|';
    const rows = store.tasks.map(t =>
      `| ${t.id} | ${t.title} | ${t.priority} | ${t.due || '—'} | ${t.tags.join(', ') || '—'} | ${t.done ? '✓' : '○'} |`
    );
    output = [headers, sep, ...rows].join('\n');
  } else {
    console.log(red(`Unknown format: ${fmt}`));
    return;
  }
  console.log(output);
}

function cmdImport(file, store) {
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    const tasks = Array.isArray(data) ? data : data.tasks;
    let imported = 0;
    for (const t of tasks) {
      if (t.title) {
        t.id = store.nextId++;
        store.tasks.push(t);
        imported++;
      }
    }
    saveStore(store);
    console.log(green(`✓ Imported ${imported} task(s)`));
  } catch (e) {
    console.log(red(`Import failed: ${e.message}`));
  }
}

function cmdHelp() {
  console.log(bold('\n  pytask — Task Manager CLI\n'));
  const cmds = [
    ['add <title>',       '--priority high|med|low  --due YYYY-MM-DD  --tag t1,t2'],
    ['list',              '--all  --priority <p>  --tag <t>  --sort due|priority|created'],
    ['done <id>',         'Mark task complete'],
    ['delete <id>',       'Remove a task'],
    ['edit <id>',         '--title t  --priority p  --due d  --tag t'],
    ['search <query>',    'Search task titles and tags'],
    ['stats',             'Show statistics dashboard'],
    ['export',            '--format json|csv|md'],
    ['import <file>',     'Import from JSON file'],
  ];
  for (const [cmd, desc] of cmds) {
    console.log(`  ${cyan('pytask')} ${green(cmd.padEnd(20))}  ${dim(desc)}`);
  }
  console.log();
}


// ══════════════════════════════════════════════════════════════════
// MAIN
// ══════════════════════════════════════════════════════════════════

function main() {
  const { command, positional, flags } = parseArgs(process.argv);
  const store = loadStore();

  switch (command) {
    case 'add':
      cmdAdd(positional, flags, store);
      break;
    case 'list': case 'ls':
      cmdList(flags, store);
      break;
    case 'done': case 'complete':
      cmdDone(parseInt(positional[0]), store);
      break;
    case 'delete': case 'rm': case 'remove':
      cmdDelete(parseInt(positional[0]), store);
      break;
    case 'edit':
      cmdEdit(parseInt(positional[0]), flags, store);
      break;
    case 'search': case 'find':
      cmdSearch(positional.join(' '), store);
      break;
    case 'stats':
      cmdStats(store);
      break;
    case 'export':
      cmdExport(flags, store);
      break;
    case 'import':
      cmdImport(positional[0], store);
      break;
    case 'help': case '--help': case '-h': default:
      cmdHelp();
  }
}

main();
