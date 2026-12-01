# Spec Delta

## MODIFIED Requirements

### Requirement: Packaged extension
The build SHALL produce a single `.vsix` containing the bundled extension, the renderer IIFE bundle, and no `node_modules`. Its total size SHALL be no more than 1 MB.

#### Scenario: VSIX contents
- **WHEN** the package build runs
- **THEN** a `.vsix` is produced that is no larger than 1 MB, contains `dist/extension.js` and `media/boardy-renderer.iife.js`, and contains no `node_modules` directory
