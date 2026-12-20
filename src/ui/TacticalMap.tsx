import { useEffect, useState } from 'react';
import {
  CircleMarker,
  MapContainer,
  Polygon,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
  ZoomControl,
} from 'react-leaflet';
import { type Coordinates, coordinates, type MapShape, type MapToken } from '@/domain/tactical';
import { t } from '@/lib/i18n';

const nasaTiles =
  'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/BlueMarble_ShadedRelief_Bathymetry/default/GoogleMapsCompatible_Level8/{z}/{y}/{x}.jpeg';

function MapControls({
  position,
  onPick,
  zoom,
}: {
  position: Coordinates;
  onPick: (point: Coordinates) => void;
  zoom: number;
}) {
  const map = useMap();
  const [lat, lng] = position;
  useEffect(() => {
    map.setView([lat, lng], zoom, { animate: false });
  }, [map, lat, lng, zoom]);
  useEffect(() => {
    const observer = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    observer.observe(map.getContainer());
    return () => observer.disconnect();
  }, [map]);
  useMapEvents({
    click(event) {
      const next = coordinates.safeParse(
        [event.latlng.lat, event.latlng.wrap().lng].map((value) => Number(value.toFixed(6))),
      );
      if (next.success) onPick(next.data);
    },
  });
  return null;
}

interface Props {
  position: Coordinates;
  markers: MapToken[];
  shapes: MapShape[];
  draft: Coordinates[];
  selected: string | null;
  onPick: (point: Coordinates) => void;
  onSelect: (id: string) => void;
  zoom?: number;
}

export function TacticalMap({
  position,
  markers,
  shapes,
  draft,
  selected,
  onPick,
  onSelect,
  zoom = 14,
}: Props) {
  const [base, setBase] = useState('streets');
  return (
    <>
      <label className="plan-label tactical-layer">
        {t('Mapa base')}
        <select value={base} onChange={(event) => setBase(event.target.value)}>
          <option value="streets">{t('Calles · OpenStreetMap')}</option>
          <option value="satellite">{t('Referencia satelital · NASA')}</option>
          <option value="none">{t('Solo elementos del ejercicio')}</option>
        </select>
      </label>
      <section className="tactical-map" aria-label={t('Mapa de la mesa táctica')}>
        <MapContainer
          center={position}
          zoom={zoom}
          maxZoom={19}
          scrollWheelZoom={false}
          zoomControl={false}
        >
          <ZoomControl key={t('Acercar')} zoomInTitle={t('Acercar')} zoomOutTitle={t('Alejar')} />
          {base === 'streets' && (
            <TileLayer
              key="streets"
              url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
              attribution={'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'}
              maxZoom={19}
            />
          )}
          {base === 'satellite' && (
            <TileLayer
              key="satellite"
              url={nasaTiles}
              maxNativeZoom={8}
              maxZoom={19}
              attribution={'<a href="https://earthdata.nasa.gov/gibs">NASA GIBS</a>'}
            />
          )}
          <MapControls position={position} onPick={onPick} zoom={zoom} />
          <CircleMarker
            center={position}
            radius={5}
            interactive={false}
            pathOptions={{ color: '#456278' }}
          />
          {shapes.map(({ id, label, kind, points }) =>
            kind === 'Perímetro' ? (
              <Polygon
                key={id}
                positions={points}
                pathOptions={{ color: '#bd542c', fillOpacity: 0.13 }}
              >
                <Tooltip>{t(label)}</Tooltip>
              </Polygon>
            ) : (
              <Polyline
                key={id}
                positions={points}
                pathOptions={{ color: '#206943', dashArray: '8 4' }}
              >
                <Tooltip>{t(label)}</Tooltip>
              </Polyline>
            ),
          )}
          {draft.length > 0 && (
            <Polyline positions={draft} pathOptions={{ color: '#c46528', dashArray: '4 4' }} />
          )}
          {markers.map((marker) => {
            const color = marker.kind === 'Peligro' ? '#bd542c' : '#126986';
            return (
              <CircleMarker
                key={marker.id}
                center={marker.position}
                radius={selected === marker.id ? 10 : 7}
                bubblingMouseEvents={false}
                eventHandlers={{ click: () => onSelect(marker.id) }}
                pathOptions={{ color, fillColor: color, fillOpacity: 0.8 }}
              >
                <Tooltip>
                  {t(marker.label)} · {t(marker.kind)}
                </Tooltip>
              </CircleMarker>
            );
          })}
        </MapContainer>
      </section>
    </>
  );
}
