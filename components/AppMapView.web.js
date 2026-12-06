import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

const TILE_SIZE = 256;
const MIN_ZOOM = 3;
const MAX_ZOOM = 18;
const CLUSTER_RADIUS = 34;

const clamp = (value, minimum, maximum) =>
  Math.max(minimum, Math.min(maximum, value));

const project = (latitude, longitude, zoom) => {
  const scale = TILE_SIZE * 2 ** zoom;
  const safeLatitude = clamp(latitude, -85.0511, 85.0511);
  const sinLatitude = Math.sin((safeLatitude * Math.PI) / 180);

  return {
    x: ((longitude + 180) / 360) * scale,
    y:
      (0.5 - Math.log((1 + sinLatitude) / (1 - sinLatitude)) / (4 * Math.PI)) *
      scale,
  };
};

const unproject = (x, y, zoom) => {
  const scale = TILE_SIZE * 2 ** zoom;
  const longitude = (x / scale) * 360 - 180;
  const normalizedY = Math.PI * (1 - (2 * y) / scale);

  return {
    latitude: (Math.atan(Math.sinh(normalizedY)) * 180) / Math.PI,
    longitude: ((longitude + 540) % 360) - 180,
  };
};

const getZoomForRegion = (region, width) =>
  clamp(
    Math.round(
      Math.log2(
        (360 * Math.max(width, 320)) /
          (TILE_SIZE * (region?.longitudeDelta || 0.08))
      )
    ),
    MIN_ZOOM,
    MAX_ZOOM
  );

const getChildCallout = (marker) =>
  React.Children.toArray(marker?.props?.children).find(
    (child) => React.isValidElement(child) && typeof child.props?.onPress === 'function'
  );

const groupMarkers = (markers) => {
  const groups = [];

  markers.forEach((marker) => {
    const group = groups.find((candidate) =>
      Math.hypot(candidate.x - marker.x, candidate.y - marker.y) <= CLUSTER_RADIUS
    );

    if (!group) {
      groups.push({ ...marker, members: [marker] });
      return;
    }

    group.members.push(marker);
    group.x = group.members.reduce((sum, item) => sum + item.x, 0) / group.members.length;
    group.y = group.members.reduce((sum, item) => sum + item.y, 0) / group.members.length;
    if (group.color !== marker.color) group.color = '#084424';
  });

  return groups;
};

const getMapRegion = (center, zoom, size) => {
  const longitudeDelta =
    (360 * Math.max(size.width, 320)) / (TILE_SIZE * 2 ** zoom);

  return {
    ...center,
    longitudeDelta,
    latitudeDelta:
      longitudeDelta * (size.height / Math.max(size.width, 320)),
  };
};

export default function AppMapViewWeb({
  style,
  initialRegion,
  showsUserLocation,
  userLocation,
  onRegionChangeComplete,
  onRecenterPress,
  accessibilityLabels = {},
  children,
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState(() => ({
    center: {
      latitude: initialRegion?.latitude ?? 48.8566,
      longitude: initialRegion?.longitude ?? 2.3522,
    },
    zoom: getZoomForRegion(initialRegion, 320),
  }));
  const [selectedMarker, setSelectedMarker] = useState(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef(null);
  const lastRegionRef = useRef(initialRegion);
  const lastWidthRef = useRef(0);
  const hasInteractedRef = useRef(false);

  useEffect(() => {
    const previous = lastRegionRef.current;
    const centerChanged =
      previous?.latitude !== initialRegion?.latitude ||
      previous?.longitude !== initialRegion?.longitude;
    const scaleChanged =
      previous?.latitudeDelta !== initialRegion?.latitudeDelta ||
      previous?.longitudeDelta !== initialRegion?.longitudeDelta;
    const widthChanged = lastWidthRef.current !== size.width;

    lastRegionRef.current = initialRegion;
    lastWidthRef.current = size.width;
    if (!centerChanged && !scaleChanged && !widthChanged) return;

    setView((current) => ({
      center: centerChanged
        ? {
            latitude: initialRegion?.latitude ?? current.center.latitude,
            longitude: initialRegion?.longitude ?? current.center.longitude,
          }
        : current.center,
      zoom: scaleChanged || (widthChanged && !hasInteractedRef.current)
        ? getZoomForRegion(initialRegion, size.width || 320)
        : current.zoom,
    }));
    setSelectedMarker(null);
  }, [
    initialRegion,
    initialRegion?.latitude,
    initialRegion?.longitude,
    initialRegion?.latitudeDelta,
    initialRegion?.longitudeDelta,
    size.width,
  ]);

  const zoom = view.zoom;
  const centerPoint = project(view.center.latitude, view.center.longitude, zoom);
  const left = centerPoint.x - size.width / 2;
  const top = centerPoint.y - size.height / 2;

  const mapData = useMemo(() => {
    if (!size.width || !size.height) {
      return { tiles: [], markers: [], userPoint: null };
    }

    const firstTileX = Math.floor(left / TILE_SIZE);
    const lastTileX = Math.floor((left + size.width) / TILE_SIZE);
    const firstTileY = Math.floor(top / TILE_SIZE);
    const lastTileY = Math.floor((top + size.height) / TILE_SIZE);
    const tileCount = 2 ** zoom;
    const tiles = [];

    for (let tileY = firstTileY; tileY <= lastTileY; tileY += 1) {
      if (tileY < 0 || tileY >= tileCount) continue;
      for (let tileX = firstTileX; tileX <= lastTileX; tileX += 1) {
        const wrappedX = ((tileX % tileCount) + tileCount) % tileCount;
        tiles.push({
          key: `${zoom}/${wrappedX}/${tileY}`,
          uri: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${tileY}.png`,
          left: tileX * TILE_SIZE - left,
          top: tileY * TILE_SIZE - top,
        });
      }
    }

    const markers = React.Children.toArray(children)
      .filter(
        (child) =>
          React.isValidElement(child) &&
          Number.isFinite(child.props?.coordinate?.latitude) &&
          Number.isFinite(child.props?.coordinate?.longitude)
      )
      .map((marker) => {
        const point = project(
          marker.props.coordinate.latitude,
          marker.props.coordinate.longitude,
          zoom
        );
        return {
          key: marker.key || `${point.x}:${point.y}`,
          title: marker.props.title || '',
          x: point.x - left,
          y: point.y - top,
          color: marker.props.pinColor || '#C8331A',
          callout: getChildCallout(marker),
        };
      })
      .filter(
        (marker) =>
          marker.x >= -CLUSTER_RADIUS &&
          marker.x <= size.width + CLUSTER_RADIUS &&
          marker.y >= -CLUSTER_RADIUS &&
          marker.y <= size.height + CLUSTER_RADIUS
      );

    const groupedMarkers = groupMarkers(markers).map((group) => ({
      ...group,
      callout: group.members.length === 1 ? group.members[0].callout : null,
    }));

    const userPoint =
      showsUserLocation &&
      Number.isFinite(userLocation?.latitude) &&
      Number.isFinite(userLocation?.longitude)
        ? project(userLocation.latitude, userLocation.longitude, zoom)
        : null;

    return {
      tiles,
      markers: groupedMarkers,
      userPoint: userPoint
        ? { x: userPoint.x - left, y: userPoint.y - top }
        : null,
    };
  }, [
    children,
    left,
    showsUserLocation,
    size,
    top,
    userLocation,
    zoom,
  ]);

  const updateRegion = (nextView) => {
    hasInteractedRef.current = true;
    setView(nextView);
    onRegionChangeComplete?.(getMapRegion(nextView.center, nextView.zoom, size));
  };

  const handlePointerDown = (event) => {
    if (event.button !== undefined && event.button !== 0) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startPoint: project(view.center.latitude, view.center.longitude, zoom),
      moved: false,
    };
    event.currentTarget?.setPointerCapture?.(event.pointerId);
    setSelectedMarker(null);
  };

  const handlePointerMove = (event) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;

    const deltaX = event.clientX - drag.startX;
    const deltaY = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(deltaX, deltaY) < 4) return;

    drag.moved = true;
    hasInteractedRef.current = true;
    setIsDragging(true);
    setView((current) => ({
      ...current,
      center: unproject(drag.startPoint.x - deltaX, drag.startPoint.y - deltaY, current.zoom),
    }));
  };

  const finishPointer = (event) => {
    const drag = dragRef.current;
    if (!drag || (event?.pointerId !== undefined && drag.pointerId !== event.pointerId)) return;

    dragRef.current = null;
    setIsDragging(false);
    if (drag.moved) {
      onRegionChangeComplete?.(getMapRegion(view.center, view.zoom, size));
    }
  };

  const changeZoom = (amount) => {
    hasInteractedRef.current = true;
    setView((current) => {
      const nextView = { ...current, zoom: clamp(current.zoom + amount, MIN_ZOOM, MAX_ZOOM) };
      onRegionChangeComplete?.(getMapRegion(nextView.center, nextView.zoom, size));
      return nextView;
    });
  };

  const centerOnUser = () => {
    if (onRecenterPress) {
      onRecenterPress();
      return;
    }
    if (!Number.isFinite(userLocation?.latitude) || !Number.isFinite(userLocation?.longitude)) {
      return;
    }
    updateRegion({ center: userLocation, zoom: Math.max(view.zoom, getZoomForRegion(initialRegion, size.width || 320)) });
  };

  const focusCluster = (cluster) => {
    if (cluster.members.length === 1) {
      setSelectedMarker((current) => current === cluster.key ? null : cluster.key);
      return;
    }

    const target = unproject(
      centerPoint.x + cluster.x - size.width / 2,
      centerPoint.y + cluster.y - size.height / 2,
      zoom
    );
    updateRegion({
      center: target,
      zoom: Math.min(MAX_ZOOM, zoom + 2),
    });
  };

  return (
    <View
      style={[
        styles.map,
        { cursor: isDragging ? 'grabbing' : 'grab', touchAction: 'none', userSelect: 'none' },
        style,
      ]}
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSize((current) =>
          current.width === width && current.height === height
            ? current
            : { width, height }
        );
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={finishPointer}
      onPointerCancel={finishPointer}
      onWheel={(event) => {
        event.preventDefault?.();
        changeZoom(event.deltaY < 0 ? 1 : -1);
      }}
    >
      {mapData.tiles.map((tile) => (
        <Image
          key={tile.key}
          source={{ uri: tile.uri }}
          resizeMode="stretch"
          style={[styles.tile, { left: tile.left, top: tile.top }]}
        />
      ))}

      {mapData.markers.map((marker) => {
        const isCluster = marker.members.length > 1;
        return (
          <React.Fragment key={marker.key}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={isCluster
                ? accessibilityLabels.cluster?.(marker.members.length)
                : accessibilityLabels.openPlace?.(marker.title)}
              onPointerDown={(event) => event.stopPropagation()}
              onPress={() => focusCluster(marker)}
              style={[
                isCluster ? styles.cluster : styles.pin,
                isCluster
                  ? { left: marker.x - 18, top: marker.y - 18, backgroundColor: marker.color }
                  : { left: marker.x - 14, top: marker.y - 30 },
              ]}
            >
              {isCluster ? (
                <Text style={styles.clusterCount}>{marker.members.length}</Text>
              ) : (
                <Ionicons name="location" size={30} color={marker.color} />
              )}
            </Pressable>

            {selectedMarker === marker.key && marker.callout ? (
              <Pressable
                accessibilityRole="button"
                onPointerDown={(event) => event.stopPropagation()}
                onPress={marker.callout.props.onPress}
                style={[
                  styles.callout,
                  {
                    left: clamp(marker.x - 105, 8, Math.max(8, size.width - 218)),
                    top: marker.y > 150 ? marker.y - 145 : marker.y + 18,
                  },
                ]}
              >
                {marker.callout.props.children}
              </Pressable>
            ) : null}
          </React.Fragment>
        );
      })}

      {mapData.userPoint ? (
        <View
          accessibilityLabel={accessibilityLabels.userLocation}
          style={[
            styles.userPin,
            { left: mapData.userPoint.x - 8, top: mapData.userPoint.y - 8 },
          ]}
        />
      ) : null}

      <View style={styles.mapControls} onPointerDown={(event) => event.stopPropagation()}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabels.zoomIn}
          onPress={() => changeZoom(1)}
          style={styles.mapControl}
        >
          <Ionicons name="add" size={22} color="#173822" />
        </Pressable>
        <View style={styles.controlDivider} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabels.zoomOut}
          onPress={() => changeZoom(-1)}
          style={styles.mapControl}
        >
          <Ionicons name="remove" size={22} color="#173822" />
        </Pressable>
        <View style={styles.controlDivider} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={accessibilityLabels.recenter}
          onPress={centerOnUser}
          disabled={!onRecenterPress && !userLocation}
          style={styles.mapControl}
        >
          <Ionicons name="locate-outline" size={19} color="#173822" />
        </Pressable>
      </View>
    </View>
  );
}

export const Marker = () => null;
export const Callout = () => null;
export const Polyline = () => null;

const styles = StyleSheet.create({
  map: {
    flex: 1,
    minHeight: 260,
    backgroundColor: '#F3E7CA',
    borderRadius: 16,
    overflow: 'hidden',
    position: 'relative',
  },
  tile: {
    width: TILE_SIZE,
    height: TILE_SIZE,
    position: 'absolute',
    pointerEvents: 'none',
  },
  pin: {
    width: 34,
    height: 38,
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
    cursor: 'pointer',
  },
  cluster: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 3,
    cursor: 'pointer',
    boxShadow: '0 2px 8px rgba(16, 43, 25, 0.28)',
  },
  clusterCount: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  callout: {
    position: 'absolute',
    zIndex: 4,
    width: 210,
    cursor: 'pointer',
  },
  userPin: {
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: '#2F80ED',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    position: 'absolute',
    zIndex: 2,
    boxShadow: '0 1px 5px rgba(0, 0, 0, 0.32)',
  },
  mapControls: {
    position: 'absolute',
    right: 14,
    top: 14,
    zIndex: 5,
    overflow: 'hidden',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    boxShadow: '0 2px 8px rgba(16, 43, 25, 0.2)',
  },
  mapControl: {
    width: 42,
    height: 42,
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
  },
  controlDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E6E2D9',
    marginHorizontal: 8,
  },
});
