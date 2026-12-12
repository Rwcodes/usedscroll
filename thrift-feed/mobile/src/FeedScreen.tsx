import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, FlatList, Pressable, RefreshControl,
  ScrollView, StyleSheet, Text, View,
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { fetchFeed, fetchNewCount, fetchSearches, type Listing, type SavedSearch } from './api';
import { ListingCard } from './ListingCard';
import { theme } from './theme';

const POLL_MS = 60_000;
const PAGE = 30;

export default function FeedScreen() {
  const [searches, setSearches] = useState<SavedSearch[]>([]);
  const [activeId, setActiveId] = useState<string | undefined>(undefined); // undefined = All
  const [items, setItems] = useState<Listing[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [newCount, setNewCount] = useState(0);

  const listRef = useRef<FlatList<Listing>>(null);
  // pollSince: newest first_seen we hold, used to ask "anything newer?"
  // badgeSince: what pollSince was before this load, so only listings that
  // arrived while you were looking at the old list get a NEW badge.
  const [pollSince, setPollSince] = useState<string | null>(null);
  const [badgeSince, setBadgeSince] = useState<string | null>(null);
  const pollSinceRef = useRef<string | null>(null);
  const reqId = useRef(0); // drops responses from superseded tab switches

  const load = useCallback(async (searchId?: string) => {
    const my = ++reqId.current;
    setError(null);
    try {
      const previous = pollSinceRef.current;
      const { items: rows, nextCursor } = await fetchFeed({ searchId, limit: PAGE });
      if (my !== reqId.current) return;
      const newest = rows[0]?.first_seen ?? new Date().toISOString();
      pollSinceRef.current = newest;
      setItems(rows);
      setCursor(nextCursor);
      setPollSince(newest);
      setBadgeSince(previous);
      setNewCount(0);
    } catch (e: any) {
      if (my === reqId.current) setError(e?.message ?? 'Could not load feed');
    }
  }, []);

  // Initial load: saved searches + first page.
  useEffect(() => {
    (async () => {
      try {
        const { items: s } = await fetchSearches();
        setSearches(s);
      } catch {
        // chips are optional; the combined feed still works
      }
      await load(undefined);
      setLoading(false);
    })();
  }, [load]);

  // Poll for listings added since the last load.
  useEffect(() => {
    if (!pollSince) return;
    const tick = async () => {
      try {
        const { newCount: n } = await fetchNewCount(pollSince, activeId);
        setNewCount(n);
      } catch {
        // offline or asleep; try again next tick
      }
    };
    const t = setInterval(tick, POLL_MS);
    return () => clearInterval(t);
  }, [pollSince, activeId]);

  const onRefresh = async () => {
    setRefreshing(true);
    await load(activeId);
    setRefreshing(false);
  };

  const showNew = async () => {
    listRef.current?.scrollToOffset({ offset: 0, animated: true });
    await load(activeId);
  };

  const selectTab = async (id?: string) => {
    if (id === activeId) return;
    setActiveId(id);
    pollSinceRef.current = null; // nothing is "new" in a tab you just opened
    setItems([]);
    setCursor(null);
    setLoading(true);
    await load(id);
    setLoading(false);
  };

  const loadMore = async () => {
    if (!cursor || loadingMore || refreshing) return;
    setLoadingMore(true);
    const my = reqId.current;
    try {
      const { items: more, nextCursor } = await fetchFeed({ searchId: activeId, cursor, limit: PAGE });
      if (my !== reqId.current) return;
      // Guard against overlap if a listing shifted between pages.
      setItems((prev) => {
        const have = new Set(prev.map((p) => p.id));
        return [...prev, ...more.filter((m) => !have.has(m.id))];
      });
      setCursor(nextCursor);
    } catch {
      setCursor(null); // stop hammering a failing endpoint
    } finally {
      setLoadingMore(false);
    }
  };

  const open = useCallback((l: Listing) => {
    WebBrowser.openBrowserAsync(l.url, { presentationStyle: 'pageSheet' as any }).catch(() => {});
  }, []);

  const tabs: { id?: string; name: string }[] = [{ name: 'All' }, ...searches];

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.heading}>Feed</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
          {tabs.map((t) => {
            const on = t.id === activeId;
            return (
              <Pressable key={t.id ?? 'all'} onPress={() => selectTab(t.id)} style={[styles.chip, on && styles.chipOn]}>
                <Text style={[styles.chipText, on && styles.chipTextOn]}>{t.name}</Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {newCount > 0 && (
        <Pressable style={styles.pill} onPress={showNew}>
          <Text style={styles.pillText}>
            {newCount} new listing{newCount > 1 ? 's' : ''} — tap to show
          </Text>
        </Pressable>
      )}

      {loading ? (
        <View style={styles.center}><ActivityIndicator color={theme.accent} /></View>
      ) : (
        <FlatList
          ref={listRef}
          data={items}
          keyExtractor={(l) => l.id}
          renderItem={({ item }) => (
            <ListingCard item={item} isNew={!!badgeSince && item.first_seen > badgeSince} onPress={open} />
          )}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent} />}
          onEndReached={loadMore}
          onEndReachedThreshold={0.6}
          contentContainerStyle={items.length ? styles.listPad : styles.center}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{error ? 'Something went wrong' : 'Nothing here yet'}</Text>
              <Text style={styles.emptyText}>
                {error ?? 'Create a saved search, then run /api/cron/ingest to fill the feed.'}
              </Text>
              <Pressable style={styles.retry} onPress={onRefresh}>
                <Text style={styles.retryText}>Retry</Text>
              </Pressable>
            </View>
          }
          ListFooterComponent={
            loadingMore ? <ActivityIndicator style={{ marginVertical: 20 }} color={theme.dim} />
              : items.length && !cursor ? <Text style={styles.end}>That's everything</Text>
              : null
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: theme.bg },
  header: { paddingTop: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.line },
  heading: { color: theme.text, fontSize: 28, fontWeight: '800', paddingHorizontal: 16, marginBottom: 10 },
  chips: { paddingHorizontal: 12, gap: 8, paddingBottom: 10 },
  chip: { paddingHorizontal: 14, paddingVertical: 7, borderRadius: 999, backgroundColor: theme.card },
  chipOn: { backgroundColor: theme.accent },
  chipText: { color: theme.dim, fontSize: 13, fontWeight: '600' },
  chipTextOn: { color: '#17170f' },
  pill: { backgroundColor: theme.accent, margin: 12, paddingVertical: 10, borderRadius: 999, alignItems: 'center' },
  pillText: { color: '#17170f', fontWeight: '700', fontSize: 13 },
  listPad: { paddingTop: 12, paddingBottom: 32 },
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  empty: { alignItems: 'center', paddingHorizontal: 32 },
  emptyTitle: { color: theme.text, fontSize: 17, fontWeight: '700', marginBottom: 8 },
  emptyText: { color: theme.dim, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  retry: { marginTop: 18, paddingHorizontal: 20, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: theme.line },
  retryText: { color: theme.text, fontWeight: '600' },
  end: { color: theme.dim, fontSize: 12, textAlign: 'center', marginVertical: 20 },
});
