/**
 * Converts a flat list of Markdown file paths into a hierarchical TreeNode
 * structure for display in the file explorer.
 *
 * Rules:
 * - Directories are only created if they contain at least one Markdown file (deep).
 * - Within each level: directories sort before files, both alphabetically.
 * - Files at the repo root appear as top-level nodes directly.
 */

import type { MarkdownFile, TreeNode } from '@/types';

/**
 * Build a tree from a flat file list.
 * Returns a sorted list of top-level TreeNodes.
 */
export function buildFileTree(files: MarkdownFile[]): TreeNode[] {
  // Use a plain object as a directory map to accumulate children.
  // Key = directory path (empty string = root).
  const dirMap = new Map<string, TreeNode[]>();
  dirMap.set('', []);

  // Sort files by path so the tree is deterministically ordered.
  const sorted = [...files].sort((a, b) => a.path.localeCompare(b.path));

  for (const file of sorted) {
    const parts = file.path.split('/');
    const fileName = parts[parts.length - 1];
    const dirParts = parts.slice(0, -1);

    // Ensure every ancestor directory node exists in the map.
    for (let depth = 0; depth < dirParts.length; depth++) {
      const dirPath = dirParts.slice(0, depth + 1).join('/');
      if (!dirMap.has(dirPath)) {
        dirMap.set(dirPath, []);
      }
    }

    // Add the file node to its parent directory.
    const parentPath = dirParts.join('/');
    const fileNode: TreeNode = {
      type: 'file',
      name: fileName,
      path: file.path,
      file,
    };
    dirMap.get(parentPath)!.push(fileNode);
  }

  // Build TreeNodes for directories, bottom-up so children are ready before parents.
  // Collect all dir paths sorted by depth descending.
  const allDirPaths = [...dirMap.keys()].filter((p) => p !== '');
  allDirPaths.sort((a, b) => {
    const depthA = a.split('/').length;
    const depthB = b.split('/').length;
    return depthB - depthA; // deepest first
  });

  const dirNodeMap = new Map<string, TreeNode>();

  for (const dirPath of allDirPaths) {
    const name = dirPath.split('/').pop()!;
    const children = dirMap.get(dirPath)!;

    // Add any subdirectory TreeNodes that belong here.
    const subDirNodes = [...dirNodeMap.values()].filter((node) => {
      const parentPath = node.path.includes('/')
        ? node.path.slice(0, node.path.lastIndexOf('/'))
        : '';
      return parentPath === dirPath;
    });

    const allChildren = sortTreeNodes([...subDirNodes, ...children]);
    const dirNode: TreeNode = { type: 'dir', name, path: dirPath, children: allChildren };
    dirNodeMap.set(dirPath, dirNode);
  }

  // Assemble root level: top-level dirs + root-level files.
  const rootFiles = dirMap.get('')!;
  const rootDirs = [...dirNodeMap.values()].filter(
    (node) => !node.path.includes('/'),
  );

  return sortTreeNodes([...rootDirs, ...rootFiles]);
}

/** Sort TreeNodes: directories first, then files, both by name. */
function sortTreeNodes(nodes: TreeNode[]): TreeNode[] {
  return [...nodes].sort((a, b) => {
    if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

/**
 * Flatten a tree back into a list of MarkdownFiles.
 * Useful when "select all" needs to operate on the full set.
 */
export function flattenTree(nodes: TreeNode[]): MarkdownFile[] {
  const result: MarkdownFile[] = [];
  for (const node of nodes) {
    if (node.type === 'file' && node.file) {
      result.push(node.file);
    } else if (node.type === 'dir' && node.children) {
      result.push(...flattenTree(node.children));
    }
  }
  return result;
}

/**
 * Filter the tree to nodes matching a search query.
 * Matches against the full file path (case-insensitive).
 * Returns a flat list of matching file nodes (no directory nesting).
 */
export function searchTree(nodes: TreeNode[], query: string): TreeNode[] {
  const q = query.toLowerCase().trim();
  if (!q) return nodes;

  const matches: TreeNode[] = [];
  function walk(n: TreeNode) {
    if (n.type === 'file' && n.path.toLowerCase().includes(q)) {
      matches.push(n);
    } else if (n.type === 'dir' && n.children) {
      for (const child of n.children) walk(child);
    }
  }
  for (const node of nodes) walk(node);
  return matches;
}
