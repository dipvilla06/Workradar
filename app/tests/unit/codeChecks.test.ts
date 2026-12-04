import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC_ROOT = path.resolve(__dirname, '../../src');

function collectSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectSourceFiles(full));
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe('Architecture & Adapter Code Checks (PRD P0-1)', () => {
  it('noAnswerKeyImportsInApp: nothing under app/src imports or reads answer-key files', () => {
    const files = collectSourceFiles(SRC_ROOT);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const content = fs.readFileSync(file, 'utf-8');
      expect(content, `answer-key reference found in ${file}`).not.toMatch(/answer-key/i);
    }
  });

  it('dataSourceAndBriefProviderOnly: screens get data only through DataSource and BriefProvider', () => {
    const files = collectSourceFiles(SRC_ROOT);
    const allowedDataLayerFiles = new Set(['MockDataSource.ts', 'FixtureBriefProvider.ts']);
    for (const file of files) {
      const base = path.basename(file);
      if (allowedDataLayerFiles.has(base)) continue;
      const content = fs.readFileSync(file, 'utf-8');
      expect(content, `Direct mock-data import in ${file}`).not.toContain('mock-data');
      expect(content, `Direct json import outside data layer in ${file}`).not.toMatch(/from\s+['"].*\.json['"]/);
    }
  });

  it('answerKeysOnlyReadByEvaluateScript: no app or non-evaluate script reads answer-key.json', () => {
    const appFiles = collectSourceFiles(SRC_ROOT);
    for (const file of appFiles) {
      expect(fs.readFileSync(file, 'utf-8')).not.toContain('answer-key.json');
    }
    const scriptsDir = path.resolve(__dirname, '../../scripts');
    for (const entry of fs.readdirSync(scriptsDir)) {
      if (entry === 'evaluate.ts') continue;
      const full = path.join(scriptsDir, entry);
      expect(fs.readFileSync(full, 'utf-8')).not.toContain('answer-key.json');
    }
  });
});
