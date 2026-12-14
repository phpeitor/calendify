(() => {
  const el = id => document.getElementById(id);
  const names = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const formatted = new Intl.DateTimeFormat('es-PE', { day: '2-digit', month: 'short', timeZone: 'UTC' });
  let state, blocked, open, dirty = false;
  const days = () => [...el('weekdays').querySelectorAll(':checked')].map(box => Number(box.value));
  const iso = date => date.toISOString().slice(0, 10);
  const dayTime = id => el(id).valueAsNumber / 60000;
  const slots = () => el('duration').checkValidity()
    ? Math.floor((dayTime('endTime') - dayTime('startTime')) / el('duration').valueAsNumber) : 0;

  function notice(text, error = false) {
    el('notice').textContent = text;
    el('notice').className = error ? 'text-danger' : 'text-success';
  }
  function check(parent, text, value, checked) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = value;
    input.checked = checked;
    label.append(input, text);
    el(parent).append(label);
    return input;
  }
  function preview() {
    const year = Number(el('year').value);
    const weekdays = days();
    const monthly = Array(12).fill(0);
    el('coverage').textContent = 'Los cambios se aplican solo a ' + year + '.';
    el('availability').textContent = el('enabled').checked ? 'Horario visible en el calendario al guardar.' : 'Reservas desactivadas. Puedes guardar el horario sin publicarlo.';
    el('slots').textContent = slots() > 0 ? slots() + ' turnos de ' + el('duration').value + ' minutos por día.' : 'El horario debe cubrir una cita completa.';
    if (el('enabled').checked && slots() > 0) {
      for (let d = new Date(Date.UTC(year, 0, 1)); d.getUTCFullYear() === year; d.setUTCDate(d.getUTCDate()+1)) {
        const date = iso(d);
        if (!weekdays.includes(d.getUTCDay() || 7) || blocked.has(date)) continue;
        if (state.holidays[date] && !open.has(date)) continue;
        monthly[d.getUTCMonth()]++;
      }
    }
    el('total').textContent = monthly.reduce((sum, n) => sum+n, 0);
    el('months').replaceChildren(...monthly.map((value, month) => {
      const item = document.createElement('div');
      const label = new Date(year, month, 1).toLocaleString('es-PE', {month:'short'});
      const number = document.createElement('strong');
      number.textContent = value;
      item.append(label, number);
      return item;
    }));
  }
  function holidays() {
    el('holidays').replaceChildren();
    for (const [date, name] of Object.entries(state.holidays)) {
      if (!date.startsWith(el('year').value)) continue;
      const box = check('holidays', formatted.format(new Date(date))+' · '+name, date, !open.has(date));
      box.onchange = () => box.checked ? open.delete(date) : open.add(date);
    }
    preview();
  }
  function blocks() {
    el('blocks').replaceChildren();
    const ranges = [];
    for (const date of [...blocked].sort()) {
      const last = ranges.at(-1);
      if (last && Date.parse(date) - Date.parse(last.end) === 86400000) last.end = date;
      else ranges.push({start: date, end: date});
    }
    const display = date => date.split('-').reverse().join('/');
    for (const {start, end} of ranges) {
      const row = document.createElement('div');
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn btn-link text-danger';
      remove.textContent = 'Quitar';
      remove.onclick = () => {
        for (const date of blocked) if (date >= start && date <= end) blocked.delete(date);
        blocks();
        changed();
      };
      row.append(display(start) + (start === end ? '' : ' – ' + display(end)), remove);
      el('blocks').append(row);
    }
  }
  function changed() {
    dirty = true;
    notice('Cambios sin guardar.');
    preview();
  }
  el('add').onclick = () => {
    const from = el('from'), to = el('to');
    if (!from.value || !from.checkValidity() || !to.checkValidity() || (to.value && to.value < from.value)) {
      notice('Revisa el inicio y el fin del bloqueo.', true);
      from.focus();
      return;
    }
    for (let d = new Date(from.value); iso(d) <= (to.value || from.value); d.setUTCDate(d.getUTCDate()+1)) {
      blocked.add(iso(d));
    }
    from.value = to.value = '';
    blocks();
    changed();
  };
  el('settings').onchange = changed;
  el('copy').onclick = () => {
    const source = state.previous;
    if (!source || !confirm('¿Copiar horario, días, duración y color de ' + (state.year-1) + '? Se conservan las reservas habilitadas o deshabilitadas, los feriados y los bloqueos del año seleccionado.')) return;
    for (const key of ['startTime','endTime','color']) el(key).value = source.dailySchedule[key];
    el('duration').value = source.duration;
    for (const box of el('weekdays').querySelectorAll('input')) box.checked = source.weekdays.includes(Number(box.value));
    changed();
  };
  async function request(id, payload) {
    const url = './php/programacion.php' + (id ? '?staff_id=' + encodeURIComponent(id) + '&year=' + el('year').value : '');
    const response = await fetch(url, payload ? {
      method: 'PUT', headers: {'Content-Type':'application/json'}, body: JSON.stringify(payload)
    } : {cache:'no-store'});
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result;
  }
  el('settings').onsubmit = async event => {
    event.preventDefault();
    if (el('from').value || el('to').value) return notice('Añade el bloqueo pendiente o limpia sus fechas.', true);
    if (!days().length || !(slots() > 0)) return notice('Selecciona un día y un horario que permita una cita completa.', true);
    el('save').disabled = true;
    el('year').disabled = el('professional').disabled = true;
    el('settings').inert = true;
    try {
      state = await request(state.config.staff_id, {
        enabled: el('enabled').checked, duration: el('duration').valueAsNumber, color: el('color').value,
        version: state.version,
        startTime: el('startTime').value, endTime: el('endTime').value,
        weekdays: days(), exceptions: [...blocked], openHolidays: [...open]
      });
      dirty = false;
      renderMembers();
      notice('Programación de ' + state.year + ' guardada.');
    } catch (error) {
      notice(error.message, true);
    } finally {
      el('settings').inert = false;
      el('year').disabled = el('professional').disabled = false;
      el('save').disabled = false;
    }
  };
  function renderMembers() {
    el('professional').replaceChildren(...state.members.map(member =>
      new Option(member.name + (member.enabled ? ' · Reservas habilitadas' : ' · Sin reservas'), member.id)));
    el('professional').value = state.config.staff_id;
    el('staff-panel').hidden = false;
  }
  function render(result) {
    state = result;
    dirty = false;
    const {year, config} = state;
    const daily = config.dailySchedule;
    const current = date => Number(date.slice(0,4)) >= year;
    blocked = new Set(config.exceptions.filter(current));
    open = new Set(config.openHolidays.filter(current));
    renderMembers();
    el('enabled').checked = config.enabled;
    el('duration').value = config.duration;
    el('color').value = daily.color;
    el('from').value = el('to').value = '';
    el('weekdays').replaceChildren();
    el('copy').disabled = !state.previous;
    el('copy').textContent = state.previous ? 'Copiar horario de ' + (year-1) : 'Sin horario en ' + (year-1);
    for (const key of ['startTime','endTime']) el(key).value = daily[key];
    el('year').replaceChildren(...[state.current, state.current+1].map(y => new Option(y,y)));
    el('year').value = year;
    for (const key of ['from','to']) {
      el(key).min = year+'-01-01';
      el(key).max = year+'-12-31';
    }
    names.forEach((name, i) => check('weekdays', name, i+1, config.weekdays.includes(i+1)));
    blocks();
    holidays();
    notice('');
    el('settings').hidden = false;
    el('save').disabled = false;
  }
  el('year').onchange = el('professional').onchange = async () => {
    const select = el('professional');
    if (dirty && !confirm('¿Descartar los cambios sin guardar de este profesional?')) {
      select.value = state.config.staff_id;
      el('year').value = state.year;
      return;
    }
    el('year').disabled = select.disabled = el('save').disabled = el('settings').inert = true;
    try {
      render(await request(select.value));
    } catch (error) {
      select.value = state.config.staff_id;
      el('year').value = state.year;
      notice(error.message, true);
    } finally {
      el('year').disabled = select.disabled = el('save').disabled = el('settings').inert = false;
    }
  };
  request().then(render).catch(error => notice(error.message, true));
})();
