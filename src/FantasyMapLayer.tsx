import { useEffect, useMemo, useState } from 'react';
import { G, Path } from 'react-native-svg';

import { loadFantasyTile, type FantasyTile } from './fantasyMap';
import { tileKey, tileScreenRect, tilesForRegion, type TileId } from './mercator';
import type { MapRegion, MapSize } from './hex';

type FantasyMapLayerProps = {
  region: MapRegion;
  mapSize: MapSize;
};

export function FantasyMapLayer({ region, mapSize }: FantasyMapLayerProps) {
  const tiles = useMemo(() => tilesForRegion(region, mapSize), [region, mapSize]);
  const [loaded, setLoaded] = useState<Record<string, FantasyTile>>({});

  useEffect(() => {
    let cancelled = false;
    const missing = tiles.filter((tile) => !loaded[tileKey(tile)]);
    if (missing.length === 0) {
      return;
    }
    void Promise.all(
      missing.map(async (tile) => {
        try {
          return await loadFantasyTile(tile);
        } catch {
          return { id: tile, extent: 4096, paths: [] } satisfies FantasyTile;
        }
      }),
    ).then((decoded) => {
      if (cancelled) {
        return;
      }
      setLoaded((previous) => {
        const next = { ...previous };
        for (const tile of decoded) {
          next[tileKey(tile.id)] = tile;
        }
        return next;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [loaded, tiles]);

  return (
    <>
      {tiles.map((tile) => {
        const fantasy = loaded[tileKey(tile)];
        if (!fantasy) {
          return null;
        }
        return <FantasyTileGroup key={tileKey(tile)} tile={tile} fantasy={fantasy} region={region} mapSize={mapSize} />;
      })}
    </>
  );
}

function FantasyTileGroup({
  tile,
  fantasy,
  region,
  mapSize,
}: {
  tile: TileId;
  fantasy: FantasyTile;
  region: MapRegion;
  mapSize: MapSize;
}) {
  const rect = tileScreenRect(tile, region, mapSize);
  const scale = rect.size / fantasy.extent;
  return (
    <G transform={`translate(${rect.x} ${rect.y}) scale(${scale})`}>
      {fantasy.paths.map((path, index) => (
        <Path
          key={`${tileKey(tile)}-${index}`}
          d={path.d}
          fill={path.fill ?? 'none'}
          stroke={path.stroke ?? 'none'}
          strokeWidth={path.strokeWidth ?? 0}
          fillRule={path.fillRule}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </G>
  );
}
