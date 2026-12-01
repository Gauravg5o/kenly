import { Types } from 'mongoose';
import { WorkspaceModel, type WorkspaceDocument } from '../models/workspace.model.js';

export interface CreateWorkspaceInput {
  id: Types.ObjectId;
  name: string;
  slug: string;
  ownerId: Types.ObjectId;
}

export async function createWorkspace(input: CreateWorkspaceInput): Promise<WorkspaceDocument> {
  return WorkspaceModel.create({
    _id: input.id,
    name: input.name,
    slug: input.slug,
    ownerId: input.ownerId,
    plan: 'free',
  });
}

export async function findWorkspaceById(workspaceId: string): Promise<WorkspaceDocument | null> {
  if (!Types.ObjectId.isValid(workspaceId)) {
    return null;
  }
  return WorkspaceModel.findById(workspaceId);
}

export async function findWorkspaceBySlug(slug: string): Promise<WorkspaceDocument | null> {
  return WorkspaceModel.findOne({ slug });
}

export async function deleteWorkspaceById(workspaceId: Types.ObjectId): Promise<void> {
  await WorkspaceModel.deleteOne({ _id: workspaceId });
}
