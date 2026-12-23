import { useMemo, useRef } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import Svg, { Circle, Polygon, Polyline } from 'react-native-svg';

import {
  hexesInRegion,
  shouldShowGrid,
  type HexId,
  type LatLng,
  type MapRegion,
  type MapSize,
} from './hex';
import { heatFill, maxVisits, type VisitMap } from './visits';

type HexHeatMapProps = {
  region: MapRegion;
  mapSize: MapSize;
  visits: VisitMap;
  currentHexId: HexId | null;
  homeHexId: HexId | null;
  currentFix: LatLng | null;
  routePoints: LatLng[];
  destination: LatLng | null;
  checkpoints: LatLng[];
  onRegionChange: (region: MapRegion) => void;
  onMapSize: (size: MapSize) => void;
  onPressLatLng: (point: LatLng) => void;
  onPanStart: () => void;
};

export function HexHeatMap({
  region,
  mapSize,
  visits,
  currentHexId,
  homeHexId,
  currentFix,
  routePoints,
  destination,
  checkpoints,
  onRegionChange,
  onMapSize,
  onPressLatLng,
  onPanStart,
}: HexHeatMapProps) {
  const regionRef = useRef(region);
  const sizeRef = useRef(mapSize);
  const lastPan = useRef({ x: 0, y: 0 });
  regionRef.current = region;
  sizeRef.current = mapSize;

  const showGrid = mapSize.width > 0 && shouldShowGrid(region, mapSize);
  const hexes = useMemo(() => (showGrid ? hexesInRegion(region) : []), [region, showGrid]);
  const peak = maxVisits(visits);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 3 || Math.abs(gesture.dy) > 3,
        onPanResponderGrant: () => {
          lastPan.current = { x: 0, y: 0 };
        },
        onPanResponderMove: (_, gesture) => {
          const size = sizeRef.current;
          const current = regionRef.current;
          if (size.width <= 0 || size.height <= 0) {
            return;
          }
          onPanStart();
          const dx = gesture.dx - lastPan.current.x;
          const dy = gesture.dy - lastPan.current.y;
          lastPan.current = { x: gesture.dx, y: gesture.dy };
          onRegionChange({
            ...current,
            longitude: current.longitude - (dx / size.width) * current.longitudeDelta,
            latitude: current.latitude + (dy / size.height) * current.latitudeDelta,
          });
        },
        onPanResponderRelease: (event, gesture) => {
          if (Math.abs(gesture.dx) > 6 || Math.abs(gesture.dy) > 6) {
            return;
          }
          const size = sizeRef.current;
          const current = regionRef.current;
          if (size.width <= 0 || size.height <= 0) {
            return;
          }
          onPressLatLng(screenToLatLng(event.nativeEvent.locationX, event.nativeEvent.locationY, current, size));
        },
      }),
    [onPanStart, onPressLatLng, onRegionChange],
  );

  return (
    <View
      style={styles.canvas}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        onMapSize({ width, height });
      }}
      {...panResponder.panHandlers}
    >
      {mapSize.width > 0 ? (
        <Svg width={mapSize.width} height={mapSize.height}>
          {hexes.map((hex) => {
            const visitCount = visits[hex.id]?.visits ?? 0;
            const isCurrent = currentHexId === hex.id;
            const isHome = homeHexId === hex.id;
            return (
              <Polygon
                key={hex.id}
                points={hex.coordinates
                  .map((vertex) => {
                    const screen = latLngToScreen(vertex, region, mapSize);
                    return `${screen.x},${screen.y}`;
                  })
                  .join(' ')}
                fill={
                  visitCount > 0
                    ? heatFill(visitCount, peak)
                    : isCurrent
                      ? 'rgba(15, 118, 110, 0.16)'
                      : 'rgba(15, 23, 42, 0.06)'
                }
                stroke={isHome ? '#1D4ED8' : isCurrent ? '#0F766E' : visitCount > 0 ? '#9A3412' : '#334155'}
                strokeWidth={isHome || isCurrent ? 2.5 : 1}
              />
            );
          })}
          {routePoints.length > 1 ? (
            <Polyline
              points={routePoints
                .map((point) => {
                  const screen = latLngToScreen(point, region, mapSize);
                  return `${screen.x},${screen.y}`;
                })
                .join(' ')}
              fill="none"
              stroke="#1D4ED8"
              strokeWidth={3}
            />
          ) : null}
          {checkpoints.map((checkpoint, index) => {
            const screen = latLngToScreen(checkpoint, region, mapSize);
            return <Circle key={`checkpoint-${index}`} cx={screen.x} cy={screen.y} r={6} fill="#D97706" />;
          })}
          {destination ? (
            <Circle
              cx={latLngToScreen(destination, region, mapSize).x}
              cy={latLngToScreen(destination, region, mapSize).y}
              r={7}
              fill="#1D4ED8"
            />
          ) : null}
          {currentFix ? (
            <Circle
              cx={latLngToScreen(currentFix, region, mapSize).x}
              cy={latLngToScreen(currentFix, region, mapSize).y}
              r={6}
              fill="#0F766E"
              stroke="#F8FAFC"
              strokeWidth={2}
            />
          ) : null}
        </Svg>
      ) : null}
    </View>
  );
}

export function latLngToScreen(point: LatLng, region: MapRegion, size: MapSize): { x: number; y: number } {
  const west = region.longitude - region.longitudeDelta / 2;
  const north = region.latitude + region.latitudeDelta / 2;
  return {
    x: ((point.longitude - west) / region.longitudeDelta) * size.width,
    y: ((north - point.latitude) / region.latitudeDelta) * size.height,
  };
}

export function screenToLatLng(x: number, y: number, region: MapRegion, size: MapSize): LatLng {
  const west = region.longitude - region.longitudeDelta / 2;
  const north = region.latitude + region.latitudeDelta / 2;
  return {
    longitude: west + (x / size.width) * region.longitudeDelta,
    latitude: north - (y / size.height) * region.latitudeDelta,
  };
}

const styles = StyleSheet.create({
  canvas: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#E2E8F0',
  },
});
