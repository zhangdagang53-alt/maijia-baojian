/* =========================================
   麦家小馆 · 包间预订
   顾客端交互：门店 / 日期 / 15 分钟时段 / 预约意向单 / 分享
   ========================================= */
(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* ---------- 门店信息 ---------- */
  const STORES = {
    changying: {
      name: '常营华联店',
      no: '01',
      en: 'CHANGYING',
      area: '朝阳区',
      addressLines: ['朝阳区朝阳北路17号', '华联常营购物中心西区1层'],
      addressText: '北京市朝阳区朝阳北路17号华联常营购物中心西区1层',
      landmark: '地铁6号线常营站 · 华联常营购物中心西区',
      parking: '停车以现场指引为准',
      mapQuery: '麦家小馆 常营华联店',
    },
    suzhoujie: {
      name: '苏州街店',
      no: '02',
      en: 'SUZHOUJIE',
      area: '海淀区',
      addressLines: ['海淀区苏州街3号', '大恒科技大厦一层底商'],
      addressText: '北京市海淀区苏州街3号大恒科技大厦一层底商',
      landmark: '地铁10号线苏州街站 · 大恒科技大厦一层',
      parking: '附近有停车场，具体以现场为准',
      mapQuery: '麦家小馆 苏州街店',
    },
    tongzhoubaoli: {
      name: '通州保利店',
      no: '03',
      en: 'TONGZHOU BAOLI',
      area: '通州区',
      addressLines: ['通州区新华北路与永顺南街', '交叉口东北角'],
      addressText: '北京市通州区新华北路与永顺南街交叉口东北角',
      landmark: '新华北路与永顺南街交叉口东北角',
      parking: '停车以现场指引为准',
      mapQuery: '麦家小馆 通州保利店',
    },
  };

  const PERIOD_LABELS = { lunch: '午市', dinner: '晚市', late: '夜宵' };
  const ROOMS = ['不限', '小包', '中包', '大包', '连台'];
  const OCCASIONS = ['朋友小聚', '家庭聚餐', '生日', '公司团建', '商务宴请', '其他'];
  const EXTRAS = ['生日布置', '儿童椅', '忌口/饮食要求', '停车咨询', '发票'];

  /* ---------- 时段：15 分钟一档 ---------- */
  function makeSlots(start, end, step = 15) {
    const out = [];
    const [sh, sm] = start.split(':').map(Number);
    const [eh, em] = end.split(':').map(Number);
    let total = sh * 60 + sm;
    const last = eh * 60 + em;
    while (total <= last) {
      const h = Math.floor(total / 60);
      const m = total % 60;
      out.push(`${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`);
      total += step;
    }
    return out;
  }

  const TIME_SLOTS = {
    lunch: makeSlots('11:00', '13:45'),
    dinner: makeSlots('17:00', '20:45'),
    late: [
      ...makeSlots('21:00', '23:45'),
      '00:00', '00:15', '00:30',
    ],
  };

  const isNextDayTime = (time) => /^00:/.test(time);

  /* ---------- 日期 ---------- */
  const TODAY = (() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    return d;
  })();
  const NEXT_30_DAYS = Array.from({ length: 30 }, (_, i) => addDays(TODAY, i));

  function addDays(date, days) {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return d;
  }

  function dateKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  function parseDateKey(key) {
    const [y, m, d] = String(key).split('-').map(Number);
    return new Date(y, m - 1, d);
  }

  const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  function dayDiff(a, b) {
    return Math.round((b.getTime() - a.getTime()) / 86400000);
  }

  function friendlyDate(date) {
    const diff = dayDiff(TODAY, date);
    if (diff === 0) return '今天';
    if (diff === 1) return '明天';
    if (diff === 2) return '后天';
    return `${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAYS[date.getDay()]}`;
  }

  function longDate(date) {
    return `${date.getMonth() + 1}月${date.getDate()}日 ${WEEKDAYS[date.getDay()]}`;
  }

  /* ---------- 状态 ---------- */
  function getInitialState() {
    const params = new URLSearchParams(location.search);
    const storeId = STORES[params.get('store')] ? params.get('store') : 'changying';
    const defaultDate = NEXT_30_DAYS[1] ? dateKey(NEXT_30_DAYS[1]) : dateKey(NEXT_30_DAYS[0]);
    let date = params.get('date');
    if (!NEXT_30_DAYS.some((d) => dateKey(d) === date)) date = defaultDate;

    let period = 'dinner';
    let time = '18:00';
    const paramTime = params.get('time');
    if (paramTime) {
      const found = Object.keys(TIME_SLOTS).find((p) => TIME_SLOTS[p].includes(paramTime));
      if (found) {
        period = found;
        time = paramTime;
      }
    }

    let people = Number(params.get('people'));
    if (!Number.isInteger(people) || people < 2 || people > 30) people = 8;

    const room = ROOMS.includes(params.get('room')) ? params.get('room') : '不限';
    const occasion = OCCASIONS.includes(params.get('occasion')) ? params.get('occasion') : '朋友小聚';
    const extras = (params.get('extras') || '').split(',').filter((x) => EXTRAS.includes(x));

    return {
      storeId,
      date,
      period,
      time,
      people,
      room,
      occasion,
      extras: new Set(extras),
      name: '',
      phone: '',
      note: '',
      lastBooking: null,
    };
  }

  const state = getInitialState();
  let lastFocused = null;
  let openModalEl = null;
  let toastTimer = null;

  /* ---------- DOM 引用 ---------- */
  const el = {
    storeTabs: $$('.store-tab'),
    storeNumber: $('#storeNumber'),
    storeEn: $('#storeEn'),
    storeArea: $('#storeArea'),
    storeName: $('#storeName'),
    storeAddress: $('#storeAddress'),
    storeLandmark: $('#storeLandmark'),
    storeParking: $('#storeParking'),
    storeNav: $('#storeNav'),
    copyAddress: $('#copyAddress'),
    bookThisStore: $('#bookThisStore'),
    changeStore: $('#changeStore'),
    formStoreName: $('#formStoreName'),

    form: $('#bookingForm'),
    dateList: $('#dateList'),
    dateHint: $('#dateHint'),
    periodTabs: $$('#periodTabs button'),
    timeGrid: $('#timeGrid'),
    timeHint: $('#timeHint'),
    timeError: $('#timeError'),
    peopleMinus: $('#peopleMinus'),
    peoplePlus: $('#peoplePlus'),
    peopleValue: $('#peopleValue'),
    peopleHint: $('#peopleHint'),
    quickPeople: $$('#quickPeople button'),
    roomChips: $$('#roomChips .chip'),
    occasionChips: $$('#occasionChips .chip'),
    extrasChips: $$('#extrasChips .chip'),
    guestName: $('#guestName'),
    guestPhone: $('#guestPhone'),
    guestNote: $('#guestNote'),
    noteCount: $('#noteCount'),
    contactError: $('#contactError'),
    bookingSummary: $('#bookingSummary'),
    stickySummary: $('#stickySummary'),

    successModal: $('#successModal'),
    shareModal: $('#shareModal'),
    ticketStore: $('#ticketStore'),
    ticketCode: $('#ticketCode'),
    ticketTime: $('#ticketTime'),
    ticketPeople: $('#ticketPeople'),
    ticketPref: $('#ticketPref'),
    ticketContact: $('#ticketContact'),
    ticketExtras: $('#ticketExtras'),
    ticketAddress: $('#ticketAddress'),
    ticketNote: $('#ticketNote'),
    ticketNav: $('#ticketNav'),
    copyBooking: $('#copyBooking'),
    editBooking: $('#editBooking'),

    shareTop: $('#shareTop'),
    shareFoot: $('#shareFoot'),
    shareSticky: $('#shareSticky'),
    shareQr: $('#shareQr'),
    shareLinkInput: $('#shareLinkInput'),
    copyShareLink: $('#copyShareLink'),
    nativeShare: $('#nativeShare'),
    copyInvite: $('#copyInvite'),

    stickyBar: $('#stickyBar'),
    toast: $('#toast'),
  };

  /* ---------- 小工具 ---------- */
  function showToast(text) {
    clearTimeout(toastTimer);
    el.toast.textContent = text;
    el.toast.classList.add('is-show');
    toastTimer = setTimeout(() => el.toast.classList.remove('is-show'), 2400);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
      throw new Error('clipboard-unavailable');
    } catch (err) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch (e2) {
        return false;
      }
    }
  }

  function mapUrl(store) {
    return `https://uri.amap.com/search?keyword=${encodeURIComponent(store.mapQuery)}&city=${encodeURIComponent('北京')}&src=maijia&callnative=1`;
  }

  function arrivalDate() {
    let date = parseDateKey(state.date);
    if (state.period === 'late' && isNextDayTime(state.time)) date = addDays(date, 1);
    return date;
  }

  function currentStore() {
    return STORES[state.storeId];
  }

  /* ---------- 渲染：门店 ---------- */
  function applyStore() {
    const store = currentStore();
    el.storeNumber.textContent = store.no;
    el.storeEn.textContent = store.en;
    el.storeArea.textContent = store.area;
    el.storeName.textContent = store.name;
    el.storeAddress.innerHTML = store.addressLines.map(escapeHtml).join('<br>');
    el.storeLandmark.textContent = store.landmark;
    el.storeParking.textContent = store.parking;
    el.storeNav.href = mapUrl(store);
    el.formStoreName.textContent = store.name;

    el.storeTabs.forEach((tab) => {
      const active = tab.dataset.store === state.storeId;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      tab.tabIndex = active ? 0 : -1;
    });

    updateSummary();
    updateUrl();
  }

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[c]));
  }

  function updateUrl() {
    try {
      const u = new URL(location.href);
      u.searchParams.set('store', state.storeId);
      history.replaceState(null, '', u.toString());
    } catch (e) {
      /* file:// 或受限环境：忽略，不影响交互 */
    }
  }

  /* ---------- 渲染：日期 ---------- */
  function renderDates() {
    el.dateList.innerHTML = NEXT_30_DAYS.map((date) => {
      const key = dateKey(date);
      const diff = dayDiff(TODAY, date);
      const top = diff === 0 ? '今天' : diff === 1 ? '明天' : WEEKDAYS[date.getDay()];
      const active = key === state.date;
      return `
        <button type="button" class="date-btn${active ? ' is-active' : ''}" data-date="${key}"
          aria-pressed="${active ? 'true' : 'false'}" aria-label="${longDate(date)}">
          <span class="dow">${top}</span>
          <span class="dnum">${date.getDate()}</span>
          <span class="dmonth">${date.getMonth() + 1}月</span>
        </button>`;
    }).join('');
    const activeBtn = $('.date-btn.is-active', el.dateList);
    if (activeBtn) {
      requestAnimationFrame(() => {
        // 只滚动日期横条，避免页面加载时被带到表单位置
        el.dateList.scrollLeft = Math.max(
          0,
          activeBtn.offsetLeft - el.dateList.clientWidth / 2 + activeBtn.clientWidth / 2
        );
      });
    }
    updateDateHint();
  }

  function updateDateHint() {
    const d = parseDateKey(state.date);
    const diff = dayDiff(TODAY, d);
    if (diff === 0) {
      el.dateHint.textContent = '当天预订请尽量提前；临近用餐时段，建议先与门店确认。';
    } else if (diff <= 2) {
      el.dateHint.textContent = '周末与夜宵时段较紧俏，建议尽早提交预约意向。';
    } else {
      el.dateHint.textContent = '建议提前预订；门店确认后才会正式保留包间。';
    }
  }

  /* ---------- 渲染：时段 ---------- */
  function renderTimeSlots() {
    const slots = TIME_SLOTS[state.period] || [];
    if (!slots.includes(state.time)) {
      state.time = slots[0];
    }
    el.periodTabs.forEach((tab) => {
      const active = tab.dataset.period === state.period;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', active ? 'true' : 'false');
      tab.tabIndex = active ? 0 : -1;
    });
    el.timeGrid.innerHTML = slots.map((time) => {
      const active = time === state.time;
      const nextDay = isNextDayTime(time);
      return `
        <button type="button" class="time-btn${active ? ' is-active' : ''}${nextDay ? ' is-nextday' : ''}"
          data-time="${time}" aria-pressed="${active ? 'true' : 'false'}"
          aria-label="${nextDay ? '次日 ' : ''}${time}">
          ${time}${nextDay ? '<small>次日</small>' : ''}
        </button>`;
    }).join('');
    el.timeError.hidden = true;
    el.timeHint.textContent = state.period === 'late'
      ? '夜宵 00:00 后的时段为所选日期次日凌晨。'
      : '可选时间每 15 分钟一档；最终到店时间以门店确认为准。';
    updateSummary();
  }

  /* ---------- 渲染：人数 / 表单摘要 ---------- */
  function renderPeople() {
    el.peopleValue.textContent = String(state.people);
    el.peopleMinus.disabled = state.people <= 2;
    el.peoplePlus.disabled = state.people >= 30;
    el.quickPeople.forEach((b) => {
      const active = Number(b.dataset.people) === state.people;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    el.peopleHint.textContent = state.people < 6
      ? '包间数量有限，6 人以下会按当日余量尽力安排；人数较多可备注连台。'
      : '包间按人数与当日余量安排；需要连台请在备注中说明。';
    updateSummary();
  }

  function updateSummary() {
    const store = currentStore();
    const d = parseDateKey(state.date);
    let dateText = friendlyDate(d);
    if (state.period === 'late' && isNextDayTime(state.time)) dateText = `${friendlyDate(addDays(d, 1))}（次日）`;
    el.bookingSummary.textContent = `${store.name} · ${dateText} ${state.time} · ${state.people} 位`;
    el.stickySummary.textContent = `${store.name} · ${state.people} 位`;
  }

  /* ---------- 事件：门店 ---------- */
  el.storeTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      if (state.storeId === tab.dataset.store) return;
      state.storeId = tab.dataset.store;
      applyStore();
    });
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const i = el.storeTabs.indexOf(tab);
        const next = el.storeTabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + el.storeTabs.length) % el.storeTabs.length];
        next.focus();
        next.click();
      }
    });
  });

  el.bookThisStore.addEventListener('click', () => {
    $('#booking').scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => {
      const active = $('.date-btn.is-active', el.dateList);
      if (active) active.focus({ preventScroll: true });
    }, 550);
  });

  el.changeStore.addEventListener('click', () => {
    $('#stores').scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  el.copyAddress.addEventListener('click', async () => {
    const store = currentStore();
    const ok = await copyText(`${store.name}｜${store.addressText}`);
    showToast(ok ? '地址已复制' : '复制失败，请长按地址手动复制');
  });

  /* ---------- 事件：日期 ---------- */
  el.dateList.addEventListener('click', (e) => {
    const btn = e.target.closest('.date-btn');
    if (!btn) return;
    state.date = btn.dataset.date;
    el.dateList.querySelectorAll('.date-btn').forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    updateDateHint();
    updateSummary();
  });

  /* ---------- 事件：时段 ---------- */
  el.periodTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      state.period = tab.dataset.period;
      renderTimeSlots();
    });
    tab.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const i = el.periodTabs.indexOf(tab);
        const next = el.periodTabs[(i + (e.key === 'ArrowRight' ? 1 : -1) + el.periodTabs.length) % el.periodTabs.length];
        next.focus();
        next.click();
      }
    });
  });

  el.timeGrid.addEventListener('click', (e) => {
    const btn = e.target.closest('.time-btn');
    if (!btn) return;
    state.time = btn.dataset.time;
    el.timeGrid.querySelectorAll('.time-btn').forEach((b) => {
      const active = b === btn;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    el.timeError.hidden = true;
    updateSummary();
  });

  /* ---------- 事件：人数 ---------- */
  el.peopleMinus.addEventListener('click', () => {
    state.people = Math.max(2, state.people - 1);
    renderPeople();
  });
  el.peoplePlus.addEventListener('click', () => {
    state.people = Math.min(30, state.people + 1);
    renderPeople();
  });
  el.quickPeople.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.people = Number(btn.dataset.people);
      renderPeople();
    });
  });

  /* ---------- 事件：单选/多选 chip ---------- */
  function bindSingle(container, choices, key) {
    container.addEventListener('click', (e) => {
      const btn = e.target.closest('.chip');
      if (!btn) return;
      const value = btn.dataset[key];
      if (!choices.includes(value)) return;
      state[key] = value;
      container.querySelectorAll('.chip').forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    });
  }
  bindSingle($('#roomChips'), ROOMS, 'room');
  bindSingle($('#occasionChips'), OCCASIONS, 'occasion');

  el.extrasChips.forEach((btn) => {
    btn.addEventListener('click', () => {
      const value = btn.dataset.extra;
      if (state.extras.has(value)) state.extras.delete(value);
      else state.extras.add(value);
      btn.classList.toggle('is-active', state.extras.has(value));
      btn.setAttribute('aria-pressed', state.extras.has(value) ? 'true' : 'false');
    });
  });

  /* ---------- 事件：联系信息 ---------- */
  el.guestName.addEventListener('input', () => {
    state.name = el.guestName.value;
    el.guestName.removeAttribute('aria-invalid');
    el.contactError.hidden = true;
  });
  el.guestPhone.addEventListener('input', () => {
    el.guestPhone.value = el.guestPhone.value.replace(/\D/g, '').slice(0, 11);
    state.phone = el.guestPhone.value;
    el.guestPhone.removeAttribute('aria-invalid');
    el.contactError.hidden = true;
  });
  el.guestNote.addEventListener('input', () => {
    state.note = el.guestNote.value;
    el.noteCount.textContent = String(el.guestNote.value.length);
  });

  /* ---------- 提交 ---------- */
  function buildBooking() {
    const store = currentStore();
    const arrival = arrivalDate();
    const id = `MJ-${String(arrival.getMonth() + 1).padStart(2, '0')}${String(arrival.getDate()).padStart(2, '0')}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
    return {
      id,
      storeId: state.storeId,
      storeName: store.name,
      address: store.addressText,
      mapUrl: mapUrl(store),
      dateKey: state.date,
      period: state.period,
      time: state.time,
      arrivalDateKey: dateKey(arrival),
      people: state.people,
      room: state.room,
      occasion: state.occasion,
      extras: Array.from(state.extras),
      name: state.name.trim(),
      phone: state.phone,
      note: state.note.trim(),
      createdAt: new Date().toISOString(),
    };
  }

  function validate() {
    let ok = true;
    el.timeError.hidden = true;
    el.contactError.hidden = true;
    el.guestName.removeAttribute('aria-invalid');
    el.guestPhone.removeAttribute('aria-invalid');

    if (!state.time || !TIME_SLOTS[state.period] || !TIME_SLOTS[state.period].includes(state.time)) {
      el.timeError.hidden = false;
      ok = false;
    }

    const name = el.guestName.value.trim();
    const phone = el.guestPhone.value.replace(/\D/g, '');
    let contactOk = true;

    if (!name) {
      el.guestName.setAttribute('aria-invalid', 'true');
      contactOk = false;
    }
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      el.guestPhone.setAttribute('aria-invalid', 'true');
      contactOk = false;
    }
    if (!contactOk) {
      el.contactError.hidden = false;
      ok = false;
    }

    if (!ok) {
      const target = !contactOk ? (name ? el.guestPhone : el.guestName) : el.timeGrid;
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (typeof target.focus === 'function') {
        setTimeout(() => target.focus({ preventScroll: true }), 350);
      }
      return false;
    }
    return true;
  }

  function bookingText(b) {
    const arrival = parseDateKey(b.arrivalDateKey);
    const lines = [
      '【麦家小馆 · 包间预约意向】',
      `预约单号：${b.id}`,
      `门店：${b.storeName}`,
      `到店时间：${longDate(arrival)} ${b.time}`,
      `用餐人数：${b.people} 位`,
      `包间偏好：${b.room === '不限' ? '不限（请门店按人数安排）' : b.room}`,
      `用餐主题：${b.occasion}`,
      `联系人：${b.name}`,
      `手机号：${b.phone}`,
    ];
    if (b.extras.length) lines.push(`希望提前准备：${b.extras.join('、')}`);
    if (b.note) lines.push(`备注：${b.note}`);
    lines.push(`门店地址：${b.address}`);
    lines.push('—— 请门店确认是否可安排 ——');
    return lines.join('\n');
  }

  function ticketDefaults() {
    el.ticketNote.hidden = true;
    el.ticketNote.textContent = '';
    el.ticketCode.textContent = '';
    el.ticketStore.textContent = '';
    el.ticketTime.textContent = '—';
    el.ticketPeople.textContent = '—';
    el.ticketPref.textContent = '—';
    el.ticketContact.textContent = '—';
    el.ticketExtras.textContent = '—';
    el.ticketAddress.textContent = '—';
  }

  function fillTicket(b) {
    const arrival = parseDateKey(b.arrivalDateKey);
    const nextDayNote = (b.period === 'late' && isNextDayTime(b.time)) ? '（次日凌晨）' : '';
    el.ticketStore.textContent = b.storeName;
    el.ticketCode.textContent = b.id;
    el.ticketTime.textContent = `${longDate(arrival)} ${b.time}${nextDayNote}`;
    el.ticketPeople.textContent = `${b.people} 位`;
    el.ticketPref.textContent = `${b.room === '不限' ? '包间不限' : b.room} · ${b.occasion}`;
    el.ticketContact.textContent = `${b.name}  ${b.phone}`;
    el.ticketExtras.textContent = b.extras.length ? b.extras.join('、') : '无';
    el.ticketAddress.textContent = b.address;
    if (b.note) {
      el.ticketNote.hidden = false;
      el.ticketNote.textContent = `备注：${b.note}`;
    } else {
      el.ticketNote.hidden = true;
    }
    el.ticketNav.href = b.mapUrl;
  }

  el.form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!validate()) return;
    const booking = buildBooking();
    state.lastBooking = booking;
    try {
      const all = JSON.parse(localStorage.getItem('maijia_bookings_v1') || '[]');
      all.unshift(booking);
      localStorage.setItem('maijia_bookings_v1', JSON.stringify(all.slice(0, 20)));
    } catch (err) {
      /* 隐私模式等环境无法写入本地记录：不影响预约信息生成 */
    }
    ticketDefaults();
    fillTicket(booking);
    openModal(el.successModal);
  });

  /* ---------- 复制预约信息 ---------- */
  el.copyBooking.addEventListener('click', async () => {
    if (!state.lastBooking) return;
    const ok = await copyText(bookingText(state.lastBooking));
    showToast(ok ? '预约信息已复制，请发给门店伙伴' : '复制失败，请长按上方信息手动复制');
    if (ok) {
      el.copyBooking.querySelector('span').textContent = '已复制，去微信粘贴发送';
    }
  });

  el.editBooking.addEventListener('click', () => {
    closeModal();
    setTimeout(() => {
      $('#booking').scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.guestName.focus({ preventScroll: true });
    }, 250);
  });

  /* ---------- 分享 ---------- */
  function pageUrl() {
    try {
      const u = new URL(location.href);
      u.hash = '';
      u.searchParams.set('store', state.storeId);
      // 不把填表联系信息带进分享链接
      ['date', 'time', 'people', 'room', 'occasion', 'extras'].forEach((k) => u.searchParams.delete(k));
      return u.toString();
    } catch (err) {
      return location.href.split('#')[0];
    }
  }

  function inviteText() {
    const store = currentStore();
    return [
      '麦家小馆 · 包间预订',
      '好时光，值得一间包间。',
      '北区三店可选：常营华联店 / 苏州街店 / 通州保利店',
      '选门店、日期和 15 分钟一档到店时间，提交预约意向，门店确认留包。',
      `${store.name}：${store.addressText}`,
      `查看三家门店地址与导航：${pageUrl()}`,
    ].join('\n');
  }

  function openShare() {
    el.shareLinkInput.value = pageUrl();
    // 二维码按线上地址生成；本地预览时仍显示线上二维码
    el.shareQr.style.display = '';
    openModal(el.shareModal);
  }

  [el.shareTop, el.shareFoot, el.shareSticky].forEach((btn) => {
    if (btn) btn.addEventListener('click', openShare);
  });

  el.copyShareLink.addEventListener('click', async () => {
    const ok = await copyText(pageUrl());
    showToast(ok ? '链接已复制，去微信粘贴发送吧' : '复制失败，请长按链接手动复制');
  });

  el.copyInvite.addEventListener('click', async () => {
    const ok = await copyText(inviteText());
    showToast(ok ? '邀请文案已复制，去微信粘贴发送吧' : '复制失败，请手动选择文案');
  });

  el.nativeShare.addEventListener('click', async () => {
    const text = inviteText();
    const url = pageUrl();
    if (navigator.share) {
      try {
        await navigator.share({ title: '麦家小馆 · 包间预订', text, url });
        return;
      } catch (err) {
        if (err && err.name === 'AbortError') return;
      }
    }
    const ok = await copyText(text);
    showToast(ok ? '邀请文案已复制，去微信粘贴发送吧' : '当前环境不支持直接转发，请复制链接');
  });

  el.shareLinkInput.addEventListener('focus', () => el.shareLinkInput.select());

  /* ---------- 弹窗 ---------- */
  function openModal(modal) {
    lastFocused = document.activeElement;
    openModalEl = modal;
    modal.hidden = false;
    document.body.classList.add('is-locked');
    const focusTarget = modal.querySelector('.modal');
    if (focusTarget) focusTarget.focus({ preventScroll: true });
  }

  function closeModal() {
    if (!openModalEl) return;
    openModalEl.hidden = true;
    openModalEl = null;
    if (!el.successModal.hidden || !el.shareModal.hidden) return;
    document.body.classList.remove('is-locked');
    if (lastFocused && typeof lastFocused.focus === 'function') {
      lastFocused.focus({ preventScroll: true });
    }
    lastFocused = null;
    // 重新复制按钮文案
    const copySpan = el.copyBooking.querySelector('span');
    if (copySpan) copySpan.textContent = '复制预约信息';
  }

  $$('[data-close]').forEach((node) => {
    node.addEventListener('click', closeModal);
  });

  document.addEventListener('keydown', (e) => {
    if (!openModalEl) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeModal();
      return;
    }
    if (e.key === 'Tab') {
      const focusables = $$('button:not([disabled]), a[href], input:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])', openModalEl)
        .filter((node) => node.offsetParent !== null || node === document.activeElement);
      if (!focusables.length) return;
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === openModalEl.querySelector('.modal'))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });

  /* ---------- 吸底栏出现时机 ---------- */
  function setupSticky() {
    if (!('IntersectionObserver' in window)) {
      el.stickyBar.classList.add('is-visible');
      return;
    }
    const hero = $('.hero');
    if (!hero) return;
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        el.stickyBar.classList.toggle('is-visible', !entry.isIntersecting);
      });
    }, { threshold: 0.08 });
    io.observe(hero);
  }

  /* ---------- 初始化 ---------- */
  function initChips() {
    el.roomChips.forEach((btn) => {
      const active = btn.dataset.room === state.room;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    el.occasionChips.forEach((btn) => {
      const active = btn.dataset.occasion === state.occasion;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    el.extrasChips.forEach((btn) => {
      const active = state.extras.has(btn.dataset.extra);
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function init() {
    applyStore();
    renderDates();
    renderTimeSlots();
    renderPeople();
    initChips();
    setupSticky();
    el.noteCount.textContent = String(state.note.length);
  }

  init();
})();
