import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import type { Listing } from './api';
import { money, theme, timeAgo } from './theme';

function Card({ item, isNew, onPress }: { item: Listing; isNew: boolean; onPress: (l: Listing) => void }) {
  const size = item.sizes?.length ? item.sizes.join('/') : item.size_raw;
  return (
    <Pressable
      onPress={() => onPress(item)}
      style={({ pressed }) => [styles.card, pressed && { opacity: 0.7 }]}
    >
      <Image
        source={item.images?.[0]}
        style={styles.image}
        contentFit="cover"
        transition={150}
        cachePolicy="memory-disk"
      />
      <View style={styles.body}>
        <View style={styles.row}>
          <View style={[styles.badge, { backgroundColor: theme.sources[item.source] ?? theme.dim }]}>
            <Text style={styles.badgeText}>{item.source}</Text>
          </View>
          {isNew && <Text style={styles.new}>NEW</Text>}
          <Text style={styles.time}>{timeAgo(item.posted_at ?? item.sort_at)}</Text>
        </View>

        <Text style={styles.title} numberOfLines={2}>{item.title}</Text>

        <View style={styles.row}>
          <Text style={styles.price}>{money(item.price, item.currency)}</Text>
          {!!size && <Text style={styles.meta}>Size {size}</Text>}
          {!!item.brand && <Text style={styles.meta} numberOfLines={1}>{item.brand}</Text>}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', backgroundColor: theme.card, borderRadius: 12, marginHorizontal: 12, marginBottom: 10, overflow: 'hidden' },
  image: { width: 108, height: 144, backgroundColor: theme.line },
  body: { flex: 1, padding: 10, justifyContent: 'space-between' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: { paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
  new: { color: theme.accent, fontSize: 10, fontWeight: '800' },
  time: { color: theme.dim, fontSize: 11, marginLeft: 'auto' },
  title: { color: theme.text, fontSize: 14, lineHeight: 19, marginVertical: 6 },
  price: { color: theme.text, fontSize: 16, fontWeight: '700' },
  meta: { color: theme.dim, fontSize: 12, flexShrink: 1 },
});

// Rows are static once rendered, so skip re-renders unless the NEW flag changes.
export const ListingCard = React.memo(
  Card,
  (a, b) => a.item.id === b.item.id && a.isNew === b.isNew,
);
