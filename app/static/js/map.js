// Map abstraction: Gaode/AMap when configured, OpenStreetMap (Leaflet) otherwise.
// The database stores WGS84; AMap renders GCJ-02, so coordinates are converted in/out here.
(function () {
  const config = window.PM_CONFIG || {};
  const usingAmap = config.provider === 'amap' && !!config.amapKey;

  // ---------- loaders ----------
  function loadLeaflet(callback, onError) {
    if (window.L) {
      callback();
      return;
    }
    if (!document.querySelector('link[data-leaflet]')) {
      const link = document.createElement('link');
      link.rel = 'stylesheet';
      link.href = '/static/leaflet/leaflet.css';
      link.setAttribute('data-leaflet', '1');
      document.head.appendChild(link);
    }
    const script = document.createElement('script');
    script.src = '/static/leaflet/leaflet.js';
    script.onload = callback;
    script.onerror = onError;
    document.body.appendChild(script);
  }

  function loadAmap(callback, onError) {
    if (window.AMap) {
      callback();
      return;
    }
    if (config.amapSecurityCode) {
      window._AMapSecurityConfig = { securityJsCode: config.amapSecurityCode };
    }
    const script = document.createElement('script');
    // AMap JS 1.4 uses raster tiles (no WebGL requirement), so it renders reliably
    // in headless browsers and on machines without GPU acceleration.
    script.src = 'https://webapi.amap.com/maps?v=1.4.15&key=' + encodeURIComponent(config.amapKey);
    script.onload = function () {
      if (window.AMap) callback();
      else onError();
    };
    script.onerror = onError;
    document.head.appendChild(script);
  }

  function pinHtml(selected, approximate) {
    return '<div class="pm-map-pin" data-selected="' + (selected ? '1' : '0') +
      '" data-approx="' + (approximate ? '1' : '0') + '"></div>';
  }

  function makeBanner(container, message) {
    const existing = container.querySelector('[data-map-banner]');
    if (existing) {
      if (existing.textContent !== message) existing.textContent = message;
      return;
    }
    const banner = document.createElement('div');
    banner.dataset.mapBanner = '1';
    banner.className =
      'lg-hud-light pointer-events-none absolute top-3 left-16 right-3 z-[500] rounded-control px-4 py-2 text-sm';
    banner.setAttribute('role', 'status');
    banner.textContent = message;
    container.appendChild(banner);
    window.PM.animatePanelEnter(banner);
  }

  // ---------- implementations ----------
  function createLeaflet(options, container) {
    container.setAttribute('aria-busy', 'true');
    const loading = setTimeout(function () {
      if (!container.querySelector('[data-map-banner]')) makeBanner(container, '正在加载地图…');
    }, 500);
    function finishLoading() {
      clearTimeout(loading);
      container.removeAttribute('aria-busy');
    }
    loadLeaflet(function () {
      const map = window.L.map(container, { zoomControl: false }).setView(
        options.center || [31.2304, 121.4737],
        options.zoom || 4,
      );
      window.L.control.zoom({ zoomInTitle: '放大地图', zoomOutTitle: '缩小地图' }).addTo(map);
      const layer = window.L.tileLayer(config.tileUrl || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">' +
          (config.attribution || 'OpenStreetMap contributors') +
          '</a>',
        maxZoom: 19,
      });
      let tileFailed = false;
      layer.on('loading', function () {
        tileFailed = false;
      });
      layer.on('tileerror', function () {
        tileFailed = true;
      });
      layer.on('load', function () {
        finishLoading();
        if (tileFailed) {
          const hasTiles = container.querySelector('.leaflet-tile-loaded');
          makeBanner(container, hasTiles ? '部分地图底图暂时未加载。' : '地图底图暂时不可用，请稍后重试。');
        } else if (usingAmap) {
          makeBanner(container, '高德地图加载失败，已回退到 OpenStreetMap。');
        } else {
          container.querySelector('[data-map-banner]')?.remove();
        }
      });
      layer.addTo(map);

      const markers = new Map();
      let renderedSpots;
      let pickMarker = null;

      const api = {
        map: map,
        resize: function () {
          map.invalidateSize({ animate: false });
        },
        render: function (spots, selectedId) {
          // Keep keyboard focus and the pin transition when only the selection changed.
          if (spots === renderedSpots) {
            markers.forEach(function (marker, id) {
              const button = marker.getElement();
              const pin = button.querySelector('.pm-map-pin');
              const active = id === selectedId;
              if ((pin.dataset.selected === '1') === active) return;
              pin.dataset.selected = active ? '1' : '0';
              button.setAttribute('aria-pressed', String(active));
              marker.setZIndexOffset(active ? 1000 : 0);
            });
            return;
          }
          renderedSpots = spots;
          markers.forEach(function (marker) {
            map.removeLayer(marker);
          });
          markers.clear();
          (spots || []).forEach(function (spot) {
            const marker = window.L.marker([spot.lat, spot.lng], {
              icon: window.L.divIcon({
                className: '',
                html: pinHtml(spot.id === selectedId, spot.precision === 'approximate'),
                iconSize: [22, 22],
                iconAnchor: [11, 11],
              }),
              title: spot.title,
              zIndexOffset: spot.id === selectedId ? 1000 : 0,
            }).addTo(map);
            if (options.onSelect) {
              const button = marker.getElement();
              button.setAttribute('aria-pressed', String(spot.id === selectedId));
              marker.on('click', () => options.onSelect(spot.id));
              button.addEventListener('keydown', function (event) {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                options.onSelect(spot.id, true);
              });
            } else {
              marker.bindPopup(
                '<div class="text-sm"><strong>' + window.PM.escapeHtml(spot.title) + '</strong><br>' +
                  window.PM.escapeHtml(spot.city || '') +
                  (spot.precision === 'approximate' ? '（大致位置）' : '') + '</div>',
              );
            }
            markers.set(spot.id, marker);
          });
        },
        flyTo: function (spot) {
          if (spot) map.flyTo([spot.lat, spot.lng], Math.max(map.getZoom(), 13), { animate: !window.PM.prefersReducedMotion(), duration: 0.6 });
        },
        setPick: function (value) {
          if (pickMarker) {
            map.removeLayer(pickMarker);
            pickMarker = null;
          }
          if (value) {
            pickMarker = window.L.marker([value.lat, value.lng], {
              icon: window.L.divIcon({ className: '', html: pinHtml(true, false), iconSize: [22, 22], iconAnchor: [11, 11] }),
            }).addTo(map);
          }
        },
        recenter: function (lat, lng) {
          map.flyTo([lat, lng], 13, { animate: !window.PM.prefersReducedMotion(), duration: 0.6 });
        },
      };
      if (options.pick) {
        map.on('click', function (event) {
          options.pick.onPick(event.latlng.lat, event.latlng.lng);
        });
      }
      if (options.spots?.length) api.render(options.spots);
      if (options.onReady) options.onReady(api);
    }, function () {
      finishLoading();
      makeBanner(container, '地图加载失败，请刷新页面重试。');
    });
  }

  function createAmap(options, container) {
    loadAmap(
      function () {
        const coord = window.PM.coord;
        const toGcj = function (lng, lat) {
          return coord ? coord.wgs84ToGcj02(lng, lat) : [lng, lat];
        };
        const toWgs = function (lng, lat) {
          return coord ? coord.gcj02ToWgs84(lng, lat) : [lng, lat];
        };
        // Our callers pass Leaflet-style [lat, lng], whereas AMap consumes [lng, lat].
        const center = options.center || [31.2304, 121.4737];
        const centerGcj = toGcj(center[1], center[0]);
        const map = new window.AMap.Map(container, {
          zoom: options.zoom || 4,
          center: centerGcj,
          resizeEnable: true,
          animateEnable: !window.PM.prefersReducedMotion(),
        });
        // Prefer the raster basemap so the map renders without WebGL/GPU too.
        if (window.AMap.TileLayer && typeof map.setLayers === 'function') {
          try {
            map.setLayers([new window.AMap.TileLayer({ zIndex: 1 })]);
          } catch (error) {
            /* keep the default layers */
          }
        }

        const markers = [];
        let pickMarker = null;

        const api = {
          map: map,
          resize: function () {
            if (typeof map.resize === 'function') map.resize();
          },
          render: function (spots, selectedId) {
            if (markers.length) {
              map.remove(markers);
              markers.length = 0;
              if (options.pick) map.clearMap();
            }
            (spots || []).forEach(function (spot) {
              const point = toGcj(spot.lng, spot.lat);
              const marker = new window.AMap.Marker({
                position: point,
                content: pinHtml(spot.id === selectedId, spot.precision === 'approximate'),
                offset: new window.AMap.Pixel(-11, -11),
                anchor: 'top-left',
                zIndex: spot.id === selectedId ? 200 : 100,
                title: spot.title,
              });
              marker.on('click', function () {
                if (options.onSelect) options.onSelect(spot.id);
              });
              marker.setMap(map);
              markers.push(marker);
            });
          },
          flyTo: function (spot) {
            if (!spot) return;
            const point = toGcj(spot.lng, spot.lat);
            map.setZoomAndCenter(Math.max(map.getZoom(), 13), point);
          },
          setPick: function (value) {
            if (pickMarker) {
              map.remove(pickMarker);
              pickMarker = null;
            }
            if (value) {
              const point = toGcj(value.lng, value.lat);
              pickMarker = new window.AMap.Marker({
                position: point,
                content: pinHtml(true, false),
                offset: new window.AMap.Pixel(-11, -11),
              });
              pickMarker.setMap(map);
            }
          },
          recenter: function (lat, lng) {
            const point = toGcj(lng, lat);
            map.setZoomAndCenter(13, point);
          },
        };

        if (options.pick) {
          map.on('click', function (event) {
            const wgs = toWgs(event.lnglat.getLng(), event.lnglat.getLat());
            options.pick.onPick(wgs[1], wgs[0]);
          });
        }
        window.PM._maps = window.PM._maps || {};
        window.PM._maps[options.id] = api;
        if (options.spots?.length) api.render(options.spots);
        if (options.onReady) options.onReady(api);
      },
      function () {
        makeBanner(container, '高德地图加载失败，正在加载 OpenStreetMap。');
        createLeaflet(options, container);
      },
    );
  }

  function createMap(options) {
    const container = options.container;
    if (!container) return;
    if (container.querySelector('[data-map-fallback]')) return;
    if (!usingAmap && config.provider === 'amap' && !config.amapKey) {
      const note = document.createElement('div');
      note.setAttribute('data-map-banner', '1');
      note.className =
        'absolute top-3 left-3 right-3 z-[500] rounded-control bg-[#fff4e5] text-[#946200] px-4 py-2 text-sm shadow-card';
      note.textContent = '未配置高德地图 Key（AMAP_JS_KEY），当前使用 OpenStreetMap 底图。';
      container.appendChild(note);
      setTimeout(function () {
        note.remove();
      }, 6000);
    }
    if (usingAmap) createAmap(options, container);
    else createLeaflet(options, container);
  }

  window.PM = window.PM || {};
  window.PM.createMap = createMap;
  window.PM.mapProvider = usingAmap ? 'amap' : 'osm';
})();
