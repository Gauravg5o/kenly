import type { UserDocument } from '../models/user.model.js';
import type { WorkspaceDocument } from '../models/workspace.model.js';
import { findWorkspaceBySlug } from '../repositories/workspace.repository.js';
import { generateOpaqueToken } from '../security/tokenCrypto.js';
import type { PublicUserDto, PublicWorkspaceDto } from '../types/auth.types.js';

const SLUG_SUFFIX_BYTES = 3;

export function toPublicUserDto(user: UserDocument): PublicUserDto {
  return {
    id: user._id.toString(),
    email: user.email,
    name: user.name,
    role: user.role,
    emailVerified: user.emailVerified,
    workspaceId: user.workspaceId.toString(),
    createdAt: user.createdAt.toISOString(),
  };
}

export function toPublicWorkspaceDto(workspace: WorkspaceDocument): PublicWorkspaceDto {
  return {
    id: workspace._id.toString(),
    name: workspace.name,
    slug: workspace.slug,
    plan: workspace.plan,
    createdAt: workspace.createdAt.toISOString(),
  };
}

function slugifyWorkspaceName(name: string): string {
  const normalized = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized.length > 0 ? normalized : 'workspace';
}

export async function generateUniqueWorkspaceSlug(workspaceName: string): Promise<string> {
  const baseSlug = slugifyWorkspaceName(workspaceName);
  const existing = await findWorkspaceBySlug(baseSlug);
  if (!existing) {
    return baseSlug;
  }
  return `${baseSlug}-${generateOpaqueToken(SLUG_SUFFIX_BYTES)}`;
}
