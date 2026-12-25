import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';

import type { AccountCreatedBy } from '@/services/api/types';

const CREATOR_LABEL: Record<NonNullable<AccountCreatedBy>['kind'], string> = {
  self: 'Self',
  superadmin: 'Admin',
  staff: 'Team',
  reseller: 'Reseller',
};

/** Created by: the e-mail, with who it was (self sign-up / admin / team / reseller). */
export function CreatedByCell({ createdBy }: { createdBy: AccountCreatedBy }) {
  if (!createdBy) return <>—</>;
  return (
    <Stack spacing={0.25} sx={{ alignItems: 'flex-start' }}>
      <span>{createdBy.email ?? '—'}</span>
      <Chip size="small" variant="outlined" label={CREATOR_LABEL[createdBy.kind]} />
    </Stack>
  );
}
