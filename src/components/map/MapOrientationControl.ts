import type { IControl, Map as MapLibreMap } from 'maplibre-gl';

export class MapOrientationControl implements IControl {
  private _map?: MapLibreMap;
  private _container?: HTMLElement;
  private _needleElem?: SVGElement;
  private _bearingTextElem?: HTMLElement;
  private _options: {
    showCompass?: boolean;
    showZoom?: boolean;
    showPitchToggle?: boolean;
    defaultPitch?: number;
  };

  constructor(options?: {
    showCompass?: boolean;
    showZoom?: boolean;
    showPitchToggle?: boolean;
    defaultPitch?: number;
  }) {
    this._options = {
      showCompass: options?.showCompass ?? true,
      showZoom: options?.showZoom ?? true,
      showPitchToggle: options?.showPitchToggle ?? true,
      defaultPitch: options?.defaultPitch ?? 38,
    };
  }

  onAdd(map: MapLibreMap): HTMLElement {
    this._map = map;

    const container = document.createElement('div');
    container.className =
      'maplibregl-ctrl maplibregl-ctrl-group civic-map-control flex flex-col items-center rounded-lg border border-slate-200/90 bg-white/95 shadow-md backdrop-blur-xs select-none';
    container.setAttribute('role', 'toolbar');
    container.setAttribute(
      'aria-label',
      'Map spatial navigation and orientation controls',
    );
    this._container = container;

    // 1. Compass / Reset Orientation Button
    if (this._options.showCompass) {
      const compassBtn = document.createElement('button');
      compassBtn.type = 'button';
      compassBtn.className =
        'group relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-t-lg transition-colors hover:bg-slate-100 focus:outline-none';
      compassBtn.title = 'Reset orientation to North (bearing 0°, pitch 0°)';
      compassBtn.setAttribute('aria-label', 'Reset map orientation to North');

      const needleWrapper = document.createElement('div');
      needleWrapper.className =
        'relative flex h-5 w-5 items-center justify-center transition-transform duration-200 ease-out';

      needleWrapper.innerHTML = `
        <svg viewBox="0 0 24 24" class="h-5 w-5 pointer-events-none" fill="none" xmlns="http://www.w3.org/2000/svg">
          <polygon points="12,2 16,12 12,9" fill="#DC2626" />
          <polygon points="12,2 8,12 12,9" fill="#EF4444" />
          <polygon points="12,22 16,12 12,9" fill="#94A3B8" />
          <polygon points="12,22 8,12 12,9" fill="#CBD5E1" />
          <circle cx="12" cy="12" r="1.8" fill="#FFFFFF" stroke="#64748B" stroke-width="1.2" />
        </svg>
      `;

      this._needleElem = needleWrapper.firstElementChild as SVGElement;
      compassBtn.appendChild(needleWrapper);

      compassBtn.onclick = () => {
        this._map?.easeTo({
          bearing: 0,
          pitch: 0,
          duration: 500,
        });
      };

      container.appendChild(compassBtn);
    }

    // Divider
    if (this._options.showCompass && this._options.showZoom) {
      const divider = document.createElement('div');
      divider.className = 'h-[1px] w-6 bg-slate-200';
      container.appendChild(divider);
    }

    // 2. Zoom In Button
    if (this._options.showZoom) {
      const zoomInBtn = document.createElement('button');
      zoomInBtn.type = 'button';
      zoomInBtn.className =
        'flex h-8 w-8 cursor-pointer items-center justify-center text-slate-700 hover:bg-slate-100 hover:text-slate-900 focus:outline-none';
      zoomInBtn.title = 'Zoom In (+)';
      zoomInBtn.setAttribute('aria-label', 'Zoom in');
      zoomInBtn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="12" y1="5" x2="12" y2="19"></line>
          <line x1="5" y1="12" x2="19" y2="12"></line>
        </svg>
      `;
      zoomInBtn.onclick = () => this._map?.zoomIn({ duration: 250 });
      container.appendChild(zoomInBtn);

      // 3. Zoom Out Button
      const zoomOutBtn = document.createElement('button');
      zoomOutBtn.type = 'button';
      zoomOutBtn.className =
        'flex h-8 w-8 cursor-pointer items-center justify-center text-slate-700 hover:bg-slate-100 hover:text-slate-900 focus:outline-none';
      zoomOutBtn.title = 'Zoom Out (−)';
      zoomOutBtn.setAttribute('aria-label', 'Zoom out');
      zoomOutBtn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <line x1="5" y1="12" x2="19" y2="12"></line>
        </svg>
      `;
      zoomOutBtn.onclick = () => this._map?.zoomOut({ duration: 250 });
      container.appendChild(zoomOutBtn);
    }

    // Divider
    if (this._options.showPitchToggle && this._options.showZoom) {
      const divider = document.createElement('div');
      divider.className = 'h-[1px] w-6 bg-slate-200';
      container.appendChild(divider);
    }

    // 4. Pitch / Perspective 3D Toggle Button
    if (this._options.showPitchToggle) {
      const pitchBtn = document.createElement('button');
      pitchBtn.type = 'button';
      pitchBtn.className =
        'flex h-8 w-8 cursor-pointer items-center justify-center text-slate-700 hover:bg-slate-100 hover:text-slate-900 focus:outline-none';
      pitchBtn.title = 'Toggle 2D / 3D spatial perspective';
      pitchBtn.setAttribute('aria-label', 'Toggle 2D / 3D spatial perspective');
      pitchBtn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path>
          <polyline points="3.29 7 12 12 20.71 7"></polyline>
          <line x1="12" y1="22" x2="12" y2="12"></line>
        </svg>
      `;
      pitchBtn.onclick = () => {
        if (!this._map) return;
        const currentPitch = this._map.getPitch();
        const nextPitch = currentPitch > 10 ? 0 : this._options.defaultPitch!;
        this._map.easeTo({ pitch: nextPitch, duration: 400 });
      };
      container.appendChild(pitchBtn);
    }

    // Register map listeners
    const updateHandler = () => this._update();
    map.on('rotate', updateHandler);
    map.on('pitch', updateHandler);
    map.on('zoom', updateHandler);

    this._update();
    return container;
  }

  private _update(): void {
    if (!this._map || !this._needleElem) return;
    const bearing = this._map.getBearing();
    const pitch = this._map.getPitch();
    this._needleElem.parentElement!.style.transform = `rotate(${-bearing}deg) rotateX(${pitch * 0.55}deg)`;
  }

  onRemove(): void {
    if (this._container?.parentNode) {
      this._container.parentNode.removeChild(this._container);
    }
    this._map = undefined;
    this._container = undefined;
    this._needleElem = undefined;
  }
}

