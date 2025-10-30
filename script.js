const el = id => document.getElementById(id);
    const q = el('q');
    const searchBtn = el('search');
    const status = el('status');

    const setStatus = (t, isError=false) => { status.textContent = t; status.className = isError? 'error' : 'small'; };

    const saveLast = city => {
      try{ localStorage.setItem('lastCity', city); }catch(e){}
    }
    const loadLast = () => {
      try{ return localStorage.getItem('lastCity') || '' }catch(e){return ''}
    }

    async function geocode(city){
      const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=5&language=en&format=json`;
      const res = await fetch(url);
      if(!res.ok) throw new Error('Geocoding failed');
      const data = await res.json();
      if(!data.results || data.results.length===0) throw new Error('City not found');
      // prefer exact match if present
      return data.results[0];
    }

    async function fetchWeather(lat, lon, timezone='UTC'){
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current_weather=true&hourly=temperature_2m,apparent_temperature,relativehumidity_2m,precipitation&timezone=${encodeURIComponent(timezone)}`;
      const res = await fetch(url);
      if(!res.ok) throw new Error('Weather fetch failed');
      return res.json();
    }

    function renderCurrent(place, weather){
      el('location').textContent = `${place.name}, ${place.country}${place.admin1? ' — '+place.admin1 : ''}`;
      el('temp').textContent = weather.temperature + '°C';
      el('desc').textContent = `Wind ${weather.windspeed} km/h, direction ${weather.winddirection}°`;
      el('wind').textContent = `${weather.windspeed} km/h`;
      el('pressure').textContent = weather.pressure ?? '—';
      el('time').textContent = weather.time ?? '—';
    }

    function renderHourly(hourly){
      // show the next 6 hours snapshot
      if(!hourly || !hourly.time){ el('hourly').textContent = 'No hourly data'; return }
      const nowIndex = 0; // The API returns aligned arrays with timezone applied
      const pairs = [];
      for(let i=0;i<6 && i<hourly.time.length;i++){
        pairs.push(`${hourly.time[i].slice(11,16)} — ${hourly.temperature_2m[i].toFixed(1)}°C, RH ${hourly.relativehumidity_2m[i]}%`);
      }
      el('hourly').textContent = pairs.join('\n');
    }

    async function doSearch(city){
      try{
        setStatus('Searching...');
        searchBtn.disabled = true;
        const place = await geocode(city);
        setStatus(`Found: ${place.name}, ${place.country} (lat ${place.latitude}, lon ${place.longitude})`);
        const weatherPayload = await fetchWeather(place.latitude, place.longitude, place.timezone || 'UTC');
        // current_weather field has temperature, windspeed, winddirection, time
        const current = weatherPayload.current_weather || {};
        // attempt to get pressure/humidity from hourly if present (approx)
        const hourly = weatherPayload.hourly || null;
        if(hourly){
          // find index of current time in hourly.time
          const idx = hourly.time ? hourly.time.indexOf(current.time) : -1;
          if(idx>=0){
            // attach pressure if available (open-meteo doesn't include pressure in default hourly)
            current.pressure = hourly.surface_pressure ? hourly.surface_pressure[idx] : '—';
          }
        }
        renderCurrent(place, current);
        renderHourly(hourly);
        saveLast(city);
        setStatus('Updated');
      }catch(err){
        console.error(err);
        setStatus(err.message || 'Error occurred', true);
      }finally{
        searchBtn.disabled = false;
      }
    }

    // event handlers
    searchBtn.addEventListener('click', ()=>{
      const city = q.value.trim();
      if(!city){ setStatus('Please enter a city', true); return }
      doSearch(city);
    });

    q.addEventListener('keydown', e=>{ if(e.key==='Enter'){ searchBtn.click(); }});

    // load last
    window.addEventListener('load', ()=>{
      const last = loadLast();
      if(last) { q.value = last; doSearch(last); }
    });
