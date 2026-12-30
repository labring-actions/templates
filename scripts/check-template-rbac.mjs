#!/usr/bin/env node
// Enforces KubeBlocks database RBAC and least-privilege Role rules across Sealos templates.
//
// Rules enforced on every template/*/index.yaml and template/*.yaml:
//   1. No apps.kubeblocks.io/* Cluster may set spec.componentSpecs[*].serviceAccountName.
//   2. No ServiceAccount, Role, or RoleBinding may carry the `sealos-db-provider-cr` label
//      or share metadata.name with a KubeBlocks Cluster in the same template.
//   3. No Role or ClusterRole may grant wildcard permissions (`*` on apiGroups, resources,
//      and verbs), except for the explicitly allowlisted legacy draft entry below.
//
// Usage:
//   npm install --no-save --no-package-lock js-yaml@4.3.2
//   node scripts/check-template-rbac.mjs [file ...]
//
// With no arguments it checks template/*/index.yaml and template/*.yaml.

import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import yaml from 'js-yaml';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

const RBAC_KINDS = new Set(['ServiceAccount', 'Role', 'RoleBinding']);
const ROLE_KINDS = new Set(['Role', 'ClusterRole']);
const DIRECTIVE_LINE_RE = /^[ \t]*\$\{\{\s*(if|elif|else|endif)\b([^}]*)\}\}[ \t]*\r?$/;
const DOC_SEP_RE = /^---[ \t]*\r?$/m;
const WATCHED_KIND_RE = /^kind:[ \t]*(Cluster|ServiceAccount|Role|RoleBinding|ClusterRole)\b/m;

// TODO(rbac): Remove this allowlist entry once draft template `template/laf/index.yaml`
// replaces its legacy wildcard application Role with scoped permissions or is retired.
const WILDCARD_ROLE_ALLOWLIST = new Set([
  'template/laf/index.yaml::Role::${{ defaults.app_name }}-role',
]);

export function templateFiles(baseDir = root) {
  const dir = path.join(baseDir, 'template');
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = entry.isDirectory()
      ? path.join(dir, entry.name, 'index.yaml')
      : path.join(dir, entry.name);
    if (file.endsWith('.yaml') && fs.existsSync(file)) files.push(file);
  }
  return files.sort();
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// Encodes ${{ ... }} template expressions into deterministic YAML-safe tokens so that
// identical expressions remain equal after YAML parsing and can be decoded for reporting.
function encodeTemplateExpressions(text) {
  const tokenToExpr = new Map();
  const exprToToken = new Map();
  let counter = 0;

  const sanitized = text.replace(/\$\{\{[^}]*\}\}/g, (match) => {
    let token = exprToToken.get(match);
    if (!token) {
      counter += 1;
      token = `__SEALOS_TPL_${counter}__`;
      exprToToken.set(match, token);
      tokenToExpr.set(token, match);
    }
    return token;
  });

  return { sanitized, tokenToExpr };
}

function decodeTokens(value, tokenToExpr) {
  if (typeof value !== 'string') return '';
  return value.replace(/__SEALOS_TPL_\d+__/g, (token) => tokenToExpr.get(token) ?? token);
}

function evaluateCondition(expr, mode) {
  if (mode === 'all-if') return true;
  if (mode === 'all-else' || mode === 'all-elif') return false;
  const trimmed = expr.trim();
  const looksNegated = /!==|===\s*['"]false['"]/.test(trimmed);
  if (mode === 'positive') return !looksNegated;
  if (mode === 'negative') return looksNegated;
  return true;
}

function renderConditionalBranch(lines, mode) {
  const out = [];
  // Stack entries: { parentActive, branchTaken, active }
  const stack = [];

  for (const line of lines) {
    const match = line.match(DIRECTIVE_LINE_RE);
    if (match) {
      const keyword = match[1];
      const expr = match[2] ?? '';
      if (keyword === 'if') {
        const parentActive = stack.length > 0 ? stack[stack.length - 1].active : true;
        const active = parentActive && evaluateCondition(expr, mode);
        stack.push({ parentActive, branchTaken: active, active });
      } else if (keyword === 'elif') {
        if (stack.length > 0) {
          const top = stack[stack.length - 1];
          const cond = mode === 'all-elif' ? true : evaluateCondition(expr, mode);
          const active = top.parentActive && !top.branchTaken && cond;
          top.active = active;
          top.branchTaken = top.branchTaken || active;
        }
      } else if (keyword === 'else') {
        if (stack.length > 0) {
          const top = stack[stack.length - 1];
          const active = top.parentActive && !top.branchTaken;
          top.active = active;
          top.branchTaken = true;
        }
      } else if (keyword === 'endif') {
        if (stack.length > 0) stack.pop();
      }
      continue;
    }

    if (stack.length === 0 || stack[stack.length - 1].active) {
      out.push(line);
    }
  }

  return out.join('\n');
}

function hasWildcardEntry(list) {
  return Array.isArray(list) && list.some((item) => String(item).trim() === '*');
}

function isWildcardRule(rule) {
  if (!isPlainObject(rule)) return false;
  return (
    hasWildcardEntry(rule.apiGroups) &&
    hasWildcardEntry(rule.resources) &&
    hasWildcardEntry(rule.verbs)
  );
}

function isKubeBlocksCluster(doc) {
  return (
    isPlainObject(doc) &&
    doc.kind === 'Cluster' &&
    typeof doc.apiVersion === 'string' &&
    doc.apiVersion.startsWith('apps.kubeblocks.io/')
  );
}

export function checkTemplateContent(content, relativePath) {
  const normalizedPath = relativePath.split(path.sep).join('/');
  const rawLines = content.split(/\r?\n/);
  const hasConditionals = rawLines.some((line) => DIRECTIVE_LINE_RE.test(line));
  const modes = hasConditionals
    ? ['all-if', 'all-else', 'all-elif', 'positive', 'negative']
    : ['all-if'];

  const parsedDocs = [];
  const errors = [];
  const seenErrors = new Set();

  const recordError = (key, message) => {
    if (seenErrors.has(key)) return;
    seenErrors.add(key);
    errors.push(message);
  };

  for (const mode of modes) {
    const rendered = hasConditionals ? renderConditionalBranch(rawLines, mode) : content;
    const chunks = rendered.split(DOC_SEP_RE);

    for (const chunk of chunks) {
      if (!chunk.trim()) continue;
      const { sanitized, tokenToExpr } = encodeTemplateExpressions(chunk);
      let doc;
      try {
        doc = yaml.load(sanitized, { json: true });
      } catch (error) {
        if (WATCHED_KIND_RE.test(sanitized)) {
          recordError(
            `parse::${mode}::${error.message}`,
            `cannot parse RBAC or Cluster YAML document (${mode} branch): ${error.message}`
          );
        }
        continue;
      }
      if (!isPlainObject(doc)) continue;
      parsedDocs.push({ doc, tokenToExpr });
    }
  }

  // First pass: collect all KubeBlocks Cluster metadata.name values across all branches.
  const clusterNames = new Set();
  for (const { doc, tokenToExpr } of parsedDocs) {
    if (!isKubeBlocksCluster(doc)) continue;
    const rawName = isPlainObject(doc.metadata) ? decodeTokens(String(doc.metadata.name ?? ''), tokenToExpr) : '';
    if (rawName) clusterNames.add(rawName);
  }

  // Second pass: enforce all three RBAC rules.
  for (const { doc, tokenToExpr } of parsedDocs) {
    const kind = typeof doc.kind === 'string' ? doc.kind : '';
    const meta = isPlainObject(doc.metadata) ? doc.metadata : {};
    const name = decodeTokens(String(meta.name ?? ''), tokenToExpr);
    const labels = isPlainObject(meta.labels) ? meta.labels : {};
    const resourceId = name ? `${kind}/${name}` : kind || '<unknown>';

    // Rule 1: No apps.kubeblocks.io/* Cluster may set spec.componentSpecs[*].serviceAccountName.
    if (isKubeBlocksCluster(doc)) {
      const componentSpecs = Array.isArray(doc.spec?.componentSpecs) ? doc.spec.componentSpecs : [];
      componentSpecs.forEach((comp, index) => {
        if (!isPlainObject(comp)) return;
        if (Object.prototype.hasOwnProperty.call(comp, 'serviceAccountName')) {
          const compName = decodeTokens(String(comp.name ?? index), tokenToExpr);
          const saName = decodeTokens(String(comp.serviceAccountName ?? ''), tokenToExpr);
          recordError(
            `rule1::${name}::${compName}::${saName}`,
            `${resourceId} componentSpecs[${compName}] sets serviceAccountName="${saName}". ` +
              'Omit serviceAccountName so KubeBlocks automatically manages least-privilege kb-{cluster} RBAC.'
          );
        }
      });
    }

    // Rule 2: No ServiceAccount, Role, or RoleBinding may carry `sealos-db-provider-cr`
    // or have metadata.name matching a KubeBlocks Cluster in the same template.
    if (RBAC_KINDS.has(kind)) {
      if (Object.prototype.hasOwnProperty.call(labels, 'sealos-db-provider-cr')) {
        recordError(
          `rule2-label::${kind}::${name}`,
          `${resourceId} carries forbidden label "sealos-db-provider-cr". ` +
            'Manual KubeBlocks database RBAC is forbidden; non-database Job RBAC must omit this label.'
        );
      }
      if (name && clusterNames.has(name)) {
        recordError(
          `rule2-name::${kind}::${name}`,
          `${resourceId} shares metadata.name with KubeBlocks Cluster/${name}. ` +
            'Manual RBAC for KubeBlocks database clusters is forbidden.'
        );
      }
    }

    // Rule 3: No Role or ClusterRole may contain a wildcard `*/*/*` rule.
    if (ROLE_KINDS.has(kind)) {
      const rules = Array.isArray(doc.rules) ? doc.rules : [];
      const allowKey = `${normalizedPath}::${kind}::${name}`;
      if (rules.some((rule) => isWildcardRule(rule)) && !WILDCARD_ROLE_ALLOWLIST.has(allowKey)) {
        recordError(
          `rule3::${kind}::${name}`,
          `${resourceId} grants wildcard permissions (apiGroups: ["*"], resources: ["*"], verbs: ["*"]). ` +
            'Use least-privilege apiGroups, resources, and verbs.'
        );
      }
    }
  }

  return errors;
}

export function checkTemplateFile(filePath, baseDir = root) {
  const relative = path.relative(baseDir, filePath);
  const content = fs.readFileSync(filePath, 'utf8');
  return checkTemplateContent(content, relative);
}

function annotate(level, file, message) {
  const relative = path.relative(root, file);
  const prefix = process.env.GITHUB_ACTIONS ? `::${level} file=${relative}::` : `${level}: `;
  console.log(`${prefix}${relative}: ${message}`);
}

function main() {
  const files =
    process.argv.length > 2 ? process.argv.slice(2).map((f) => path.resolve(f)) : templateFiles();
  let errorCount = 0;

  for (const file of files) {
    const errors = checkTemplateFile(file, root);
    for (const message of errors) {
      annotate('error', file, message);
    }
    errorCount += errors.length;
  }

  console.log(`Checked ${files.length} template(s) for RBAC rules: ${errorCount} error(s).`);
  process.exit(errorCount > 0 ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  main();
}
