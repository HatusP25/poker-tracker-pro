import { Link } from 'react-router-dom';
import { Play, Sparkles } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { useGroup, useUpdateGroup } from '@/hooks/useGroups';
import { cn } from '@/lib/utils';

/**
 * The Settings switch for Poker Wrapped (D-016). Off for every group until
 * somebody releases it. The preview sits inside the dialog, a step away from
 * anyone who is only scrolling past, because it gives the whole show away.
 */
const WrappedRelease = ({ groupId }: { groupId: string }) => {
  const { data: group } = useGroup(groupId);
  const updateGroup = useUpdateGroup();
  if (!group) return null;

  const set = (wrappedEnabled: boolean) =>
    updateGroup.mutate({ id: groupId, data: { wrappedEnabled } });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-5 w-5" />
          Poker Wrapped show
        </CardTitle>
        <CardDescription>
          {group.wrappedEnabled
            ? 'It’s out. Everyone in the group can play it.'
            : 'Hidden. Nobody can play it until you release it.'}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-3">
        {group.wrappedEnabled ? (
          <>
            <Link to={`/wrapped/${groupId}`} className={buttonVariants()}>
              <Play className="mr-2 h-4 w-4 fill-current" aria-hidden />
              Play the show
            </Link>
            <Button variant="outline" onClick={() => set(false)} disabled={updateGroup.isPending}>
              Hide it again
            </Button>
          </>
        ) : (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button disabled={updateGroup.isPending}>Release it</Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Release Wrapped to {group.name}?</AlertDialogTitle>
                <AlertDialogDescription>
                  It appears for everyone straight away, and anyone with the link can play it,
                  swearing included. You can hide it again whenever you like.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <Link
                  to={`/wrapped/${groupId}?preview=1`}
                  className={cn(buttonVariants({ variant: 'outline' }), 'mt-2 sm:mt-0')}
                >
                  Preview it first
                </Link>
                <AlertDialogAction onClick={() => set(true)}>Release it</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </CardContent>
    </Card>
  );
};

export default WrappedRelease;
