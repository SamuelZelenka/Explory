import { useMemo, useRef } from 'react';
import { PanResponder, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Path, Pattern, Polygon, Polyline, Rect } from 'react-native-svg';

import { FantasyMapLayer } from './FantasyMapLayer';
import {
  hexesInRegion,
  shouldShowGrid,
  type HexId,
  type LatLng,
  type MapRegion,
  type MapSize,
} from './hex';
import { latLngToScreen, panRegionByPixels, screenToLatLng } from './mercator';
import { heatFill, maxVisits, type VisitMap } from './visits';

export { latLngToScreen, screenToLatLng };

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
          onRegionChange(panRegionByPixels(current, size, dx, dy));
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
          <Defs>
            <Pattern id="parchmentGrain" patternUnits="userSpaceOnUse" width={18} height={18}>
              <Rect width={18} height={18} fill="#e6d3a3" />
              <Circle cx={3} cy={5} r={0.7} fill="#d2bc86" />
              <Circle cx={11} cy={2} r={0.5} fill="#cbb57d" />
              <Circle cx={15} cy={12} r={0.8} fill="#d8c394" />
              <Circle cx={7} cy={14} r={0.6} fill="#c4ae78" />
              <Path d="M0 9.5c4-1 8 1.2 18-0.4" stroke="#d7c28d" strokeWidth={0.6} fill="none" />
            </Pattern>
          </Defs>
          <Rect width={mapSize.width} height={mapSize.height} fill="url(#parchmentGrain)" />
          <FantasyMapLayer region={region} mapSize={mapSize} />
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
                      : 'rgba(59, 42, 26, 0.04)'
                }
                stroke={isHome ? '#1D4ED8' : isCurrent ? '#0F766E' : visitCount > 0 ? '#9A3412' : '#5c4a36'}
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

const styles = StyleSheet.create({
  canvas: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#e6d3a3',
  },
});
