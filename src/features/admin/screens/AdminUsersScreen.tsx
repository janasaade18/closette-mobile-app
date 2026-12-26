import { useCallback, useMemo, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';

import { ClosetButton, Icons } from '@/components/closet';
import { StatusBlock } from '@/components/FormKit';
import { fetchClients, type ClientRow } from '@/features/admin/api';
import { authErrorMessage } from '@/features/auth/userProfile';
import { DataTable, LetterCircle, Line, Pill, PortalCard, PortalPage, SearchBox, TwoLines, type TableColumn } from '@/features/portal/ui';
import { useRealtimeRefresh } from '@/features/portal/useRealtimeRefresh';

const nameOf = (person: ClientRow) => person.display_name || 'Closette member';

const COLUMNS: TableColumn<ClientRow>[] = [
  {
    key: 'name',
    title: 'Name',
    flex: 1.4,
    render: (person) => <TwoLines title={nameOf(person)} before={<LetterCircle name={nameOf(person)} />} />,
  },
  { key: 'email', title: 'Email', flex: 1.4, render: (person) => person.email ?? 'No email' },
  { key: 'role', title: 'Role', width: 80, render: (person) => (person.role === 'admin' ? 'Admin' : 'Client') },
  {
    key: 'joined',
    title: 'Joined',
    width: 120,
    render: (person) =>
      new Date(person.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
  },
  {
    key: 'status',
    title: 'Status',
    width: 90,
    render: (person) => (
      <Pill label={person.disabled_at ? 'Inactive' : 'Active'} tone={person.disabled_at ? 'grey' : 'olive'} />
    ),
  },
];

export default function AdminUsersScreen() {
  const router = useRouter();
  const [people, setPeople] = useState<ClientRow[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setError(null);
      setPeople(await fetchClients());
    } catch (err) {
      setError(authErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  useRealtimeRefresh({
    channel: 'admin-users-live',
    tables: ['brands'],
    onChange: () => void load(),
  });

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    if (!search) return people;
    return people.filter((person) =>
      [person.display_name ?? '', person.email ?? ''].join(' ').toLowerCase().includes(search),
    );
  }, [people, query]);

  return (
    <PortalPage
      title="Users"
      subtitle={people.length ? `${people.length.toLocaleString('en-US')} ${people.length === 1 ? 'person uses' : 'people use'} the app` : undefined}
      actions={
        <ClosetButton
          label="Add user"
          kind="navy"
          compact
          icon={Icons.add}
          onPress={() => router.push('/admin/user/new')}
        />
      }>
      <PortalCard>
        <Line>
          <SearchBox value={query} onChange={setQuery} placeholder="Search name or email" />
        </Line>
        {loading ? <StatusBlock title="Loading users" /> : null}
        {!loading && error ? (
          <StatusBlock title="Could not load users" body={error} actionLabel="Try again" onAction={() => void load()} />
        ) : null}
        {!loading && !error && visible.length === 0 ? (
          <StatusBlock title={people.length ? 'Nobody matches this search' : 'No users yet'} />
        ) : null}
        {visible.length > 0 ? (
          <DataTable
            columns={COLUMNS}
            rows={visible}
            keyOf={(person) => person.id}
            onOpen={(person) => router.push({ pathname: '/admin/user/[userId]', params: { userId: person.id } })}
          />
        ) : null}
      </PortalCard>
    </PortalPage>
  );
}
