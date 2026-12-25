import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { groupsApi } from '@/lib/api';

export const useGroups = () => {
  return useQuery({
    queryKey: ['groups'],
    queryFn: async () => {
      const response = await groupsApi.getAll();
      return response.data;
    },
  });
};

export const useGroup = (id: string) => {
  return useQuery({
    queryKey: ['groups', id],
    queryFn: async () => {
      const response = await groupsApi.getById(id);
      return response.data;
    },
    enabled: !!id,
  });
};

/** Has this group's Poker Wrapped been released? False until the server says so. */
export const useWrappedEnabled = (groupId: string) =>
  useGroup(groupId).data?.wrappedEnabled === true;

/**
 * The same question for the Wrapped pages themselves, which people reach by link.
 * While the answer is no it keeps asking, so a phone that arrived early opens by
 * itself the moment the show is released. `preview` is the host's look beforehand.
 */
export const useWrappedGate = (groupId: string, preview: boolean) => {
  const { data: group, isError } = useQuery({
    queryKey: ['groups', groupId],
    queryFn: async () => (await groupsApi.getById(groupId)).data,
    enabled: !!groupId,
    refetchOnMount: 'always',
    refetchInterval: (query) =>
      preview || !query.state.data || query.state.data.wrappedEnabled ? false : 10_000,
  });
  const open = !!group && (group.wrappedEnabled || preview);
  return { group, isError, open, locked: !!group && !open };
};

export const useCreateGroup = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: { name: string; defaultBuyIn?: number; currency?: string }) =>
      groupsApi.create(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success('Group created successfully');
    },
    onError: () => {
      toast.error('Failed to create group');
    },
  });
};

export const useUpdateGroup = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: { name?: string; defaultBuyIn?: number; currency?: string; wrappedEnabled?: boolean };
    }) => groupsApi.update(id, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      queryClient.invalidateQueries({ queryKey: ['groups', variables.id] });
      toast.success('Group updated successfully');
    },
    onError: () => {
      toast.error('Failed to update group');
    },
  });
};

export const useDeleteGroup = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => groupsApi.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['groups'] });
      toast.success('Group deleted successfully');
    },
    onError: () => {
      toast.error('Failed to delete group');
    },
  });
};
