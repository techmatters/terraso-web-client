(function () {
  'use strict';

  var manifest = window.__MANIFEST__;
  var MODES = [
    { key: 'side', label: 'Side-by-side' },
    { key: 'slider', label: 'Slider' },
    { key: 'diff', label: 'Pixel Diff' },
    { key: 'fade', label: 'Fade' }
  ];
  var FILTERS = [
    { key: 'all', label: 'All' },
    { key: 'changed', label: 'Changed' },
    { key: 'new', label: 'New' },
    { key: 'missing', label: 'Removed' },
    { key: 'identical', label: 'Identical' }
  ];
  var STATUS_LABELS = {
    changed: 'Changed',
    identical: 'Identical',
    new: 'New',
    missing: 'Removed'
  };
  // Changed, New and Removed start expanded because they are the review
  // targets; Identical is the quiet majority and starts collapsed.
  var DEFAULT_COLLAPSED = {
    changed: false,
    new: false,
    missing: false,
    identical: true
  };
  var PROJECT_ORDER = ['desktop', 'mobile'];

  var state = { status: 'all', query: '', selected: null };
  var model = [];
  var cards = [];
  var cardByKey = new Map();
  var treeLinkByKey = new Map();
  var activeDrag = null;
  var uid = 0;

  var listEl = document.getElementById('card-list');
  var treeEl = document.getElementById('tree');
  var treeEmptyEl = document.getElementById('tree-empty');
  var treeToggle = document.getElementById('tree-toggle');
  var sidebarEl = document.getElementById('tree-panel');
  var filtersEl = document.getElementById('status-filters');
  var searchEl = document.getElementById('search');
  var emptyEl = document.getElementById('empty');

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (character) {
      return {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
      }[character];
    });
  }

  function nextUid() {
    uid += 1;
    return 'v' + uid;
  }

  function formatInt(value) {
    return typeof value === 'number' ? value.toLocaleString('en-US') : '';
  }

  function formatPercent(value) {
    if (typeof value !== 'number' || !isFinite(value)) {
      return '';
    }
    if (value > 0 && value < 0.01) {
      return '<0.01%';
    }
    return value.toFixed(2) + '%';
  }

  function clamp(value, minimum, maximum) {
    return Math.max(minimum, Math.min(maximum, value));
  }

  function projectRank(name) {
    var index = PROJECT_ORDER.indexOf(name);
    return index === -1 ? PROJECT_ORDER.length : index;
  }

  function hashForKey(key) {
    return (
      '#' +
      key
        .split('/')
        .map(function (part) {
          return encodeURIComponent(part);
        })
        .join('/')
    );
  }

  function keyFromHash() {
    var raw = window.location.hash.replace(/^#/, '');
    if (!raw) {
      return null;
    }
    return raw
      .split('/')
      .map(function (part) {
        try {
          return decodeURIComponent(part);
        } catch (error) {
          return part;
        }
      })
      .join('/');
  }

  // ---------------------------------------------------------------- shell
  // template.html is static; labels, totals and the footer come from the
  // manifest so the same template serves any pair of stores.

  function runTitle(run) {
    return run.label + ' (' + (run.sha ? run.sha : 'unknown sha') + ')';
  }

  function totalBadge(status, count) {
    return (
      '<span class="total ' +
      status +
      '"><span class="total-dot" aria-hidden="true"></span><b>' +
      count +
      '</b> ' +
      STATUS_LABELS[status] +
      '</span>'
    );
  }

  function renderShell() {
    var before = manifest.before;
    var after = manifest.after;
    var totals = manifest.totals;
    document.title =
      'Screenshot diff: ' + before.label + ' \u2192 ' + after.label;
    document.getElementById('runs').innerHTML =
      '<span class="run-pill before" title="' +
      esc(runTitle(before)) +
      '">' +
      esc(before.label) +
      '</span><span class="arrow" aria-hidden="true">\u2192</span>' +
      '<span class="run-pill after" title="' +
      esc(runTitle(after)) +
      '">' +
      esc(after.label) +
      '</span>';
    document.getElementById('totals').innerHTML =
      totalBadge('changed', totals.changed) +
      totalBadge('new', totals.new) +
      totalBadge('missing', totals.missing) +
      totalBadge('identical', totals.identical);
    document.getElementById('footer').textContent =
      'Before ' +
      before.label +
      ' \u2192 after ' +
      after.label +
      ' \u00b7 ' +
      manifest.totalScreenshots +
      ' screenshot(s) \u00b7 generated ' +
      manifest.generatedAt;
  }

  // --------------------------------------------------------------- model
  // Cards and tree are rendered from this one ordered model, so their order
  // cannot diverge: manifest project order (desktop, then mobile), the entry
  // order inside each project, and first-seen order for story-file groups and
  // states.

  function buildModel() {
    var projects = manifest.projects.map(function (project, index) {
      return { project: project, index: index };
    });
    projects.sort(function (first, second) {
      var difference =
        projectRank(first.project.name) - projectRank(second.project.name);
      return difference !== 0 ? difference : first.index - second.index;
    });

    return projects.map(function (item) {
      var project = item.project;
      var groups = [];
      var groupIndex = new Map();
      var projectCards = [];
      project.entries.forEach(function (entry) {
        var slash = entry.id.indexOf('/');
        var groupName = slash === -1 ? entry.id : entry.id.slice(0, slash);
        var card = {
          key: project.name + '/' + entry.id,
          project: project.name,
          id: entry.id,
          status: entry.status,
          entry: entry,
          group: groupName,
          collapsed: DEFAULT_COLLAPSED[entry.status] === true,
          visible: true,
          el: null,
          treeLink: null,
          uid: null
        };
        var group = groupIndex.get(groupName);
        if (!group) {
          group = { name: groupName, cards: [] };
          groupIndex.set(groupName, group);
          groups.push(group);
        }
        group.cards.push(card);
        projectCards.push(card);
      });
      return { name: project.name, cards: projectCards, groups: groups };
    });
  }

  // -------------------------------------------------------------- render

  function modeButtonHtml(mode, index, active) {
    return (
      '<button type="button" class="mode-btn" data-mode="' +
      mode.key +
      '" aria-pressed="' +
      (active ? 'true' : 'false') +
      '" title="' +
      esc(mode.label + ' (key ' + (index + 1) + ')') +
      '">' +
      esc(mode.label) +
      '</button>'
    );
  }

  function modeButtonsHtml(active) {
    return MODES.map(function (mode, index) {
      return modeButtonHtml(mode, index, mode.key === active);
    }).join('');
  }

  function sizeAttrs(width, height) {
    return width && height
      ? ' width="' + width + '" height="' + height + '"'
      : '';
  }

  function dimensionsChanged(entry) {
    return entry.widthA !== entry.widthB || entry.heightA !== entry.heightB;
  }

  function dimensionsChangedReason(entry) {
    return (
      'Image dimensions changed' +
      (entry.reason ? ' (' + entry.reason + ')' : '') +
      '; use Side by side.'
    );
  }

  function shotHtml(side, entry, project) {
    var src = side === 'before' ? entry.before : entry.after;
    var label = side === 'before' ? 'Before' : 'After';
    var width = side === 'before' ? entry.widthA : entry.widthB;
    var height = side === 'before' ? entry.heightA : entry.heightB;
    if (!src) {
      return (
        '<figure class="shot placeholder"><div><strong>Not present</strong>' +
        esc(label.toLowerCase()) +
        '</div></figure>'
      );
    }
    return (
      '<figure class="shot"><img' +
      sizeAttrs(width, height) +
      ' src="' +
      esc(src) +
      '" alt="' +
      esc(label + ': ' + project + ' ' + entry.id) +
      '"><figcaption>' +
      label +
      '</figcaption></figure>'
    );
  }

  function placeholderHtml(label, reason) {
    return (
      '<div class="stage-placeholder"><div><strong>' +
      esc(label) +
      '</strong><br>' +
      esc(reason) +
      '</div></div>'
    );
  }

  function sliderHtml(entry, project) {
    if (!entry.before || !entry.after) {
      return placeholderHtml(
        'Slider',
        'Needs both a before and an after image.'
      );
    }
    if (dimensionsChanged(entry)) {
      return placeholderHtml('Slider', dimensionsChangedReason(entry));
    }
    var key = project + '/' + entry.id;
    return (
      '<div class="slider-frame" style="--split: 50%">' +
      '<img class="slider-after"' +
      sizeAttrs(entry.widthB, entry.heightB) +
      ' src="' +
      esc(entry.after) +
      '" alt="' +
      esc('After: ' + key) +
      '" style="clip-path: inset(0 0 0 50%)">' +
      '<img class="slider-before"' +
      sizeAttrs(entry.widthA, entry.heightA) +
      ' src="' +
      esc(entry.before) +
      '" alt="' +
      esc('Before: ' + key) +
      '" style="clip-path: inset(0 50% 0 0)">' +
      '<span class="overlay-tag before">before</span>' +
      '<span class="overlay-tag after">after</span>' +
      '<span class="slider-divider" aria-hidden="true"></span>' +
      '<div class="slider-handle" role="slider" tabindex="0" aria-label="' +
      esc('Split position for ' + key) +
      '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="50" aria-valuetext="50%"></div>' +
      '</div>'
    );
  }

  function diffHtml(entry, project) {
    if (!entry.diff) {
      return placeholderHtml(
        'Pixel Diff',
        entry.status === 'identical'
          ? 'No pixel differences.'
          : 'No diff image available for this screenshot.'
      );
    }
    return (
      '<div class="diff-frame"><img' +
      sizeAttrs(entry.widthB, entry.heightB) +
      ' src="' +
      esc(entry.diff) +
      '" alt="' +
      esc('Diff: ' + project + ' ' + entry.id) +
      '"></div>'
    );
  }

  function fadeHtml(entry, project) {
    if (!entry.before || !entry.after) {
      return placeholderHtml('Fade', 'Needs both a before and an after image.');
    }
    if (dimensionsChanged(entry)) {
      return placeholderHtml('Fade', dimensionsChangedReason(entry));
    }
    var key = project + '/' + entry.id;
    return (
      '<div class="fade-frame">' +
      '<img class="fade-before"' +
      sizeAttrs(entry.widthA, entry.heightA) +
      ' src="' +
      esc(entry.before) +
      '" alt="' +
      esc('Before: ' + key) +
      '">' +
      '<img class="fade-after"' +
      sizeAttrs(entry.widthB, entry.heightB) +
      ' src="' +
      esc(entry.after) +
      '" alt="' +
      esc('After: ' + key) +
      '" style="opacity: 0.5">' +
      '<span class="overlay-tag before">before</span>' +
      '<span class="overlay-tag after">after</span>' +
      '</div>'
    );
  }

  function fadeControlsHtml(card) {
    if (
      !card.entry.before ||
      !card.entry.after ||
      dimensionsChanged(card.entry)
    ) {
      return '';
    }
    // The range itself is created on demand by ensureFadeControls, so a
    // card in any other mode has no range input in the DOM at all.
    return '<div class="fade-controls" data-fade-controls></div>';
  }

  function ensureFadeControls(card) {
    var host = card.el.querySelector('[data-fade-controls]');
    if (!host || host.querySelector('[data-fade-range]')) {
      return;
    }
    var inputId = 'fade-' + card.uid;
    var value = card.el.dataset.fade;
    host.innerHTML =
      '<label class="fade-label" for="' +
      inputId +
      '">After opacity</label>' +
      '<input class="fade-range" id="' +
      inputId +
      '" type="range" min="0" max="100" step="1" value="' +
      value +
      '" data-fade-range>' +
      '<output class="fade-readout" for="' +
      inputId +
      '" data-fade-readout>' +
      value +
      '%</output>';
    setFade(card, Number(value));
  }

  function removeFadeControls(card) {
    var host = card.el.querySelector('[data-fade-controls]');
    if (host) {
      host.innerHTML = '';
    }
  }

  function cardHtml(card) {
    var localUid = nextUid();
    var entry = card.entry;
    var expanded = !card.collapsed;
    var bodyId = 'body-' + localUid;
    var pixel = '';
    if (entry.status === 'changed') {
      pixel =
        entry.pixels !== null && entry.pixels !== undefined
          ? formatInt(entry.pixels) + ' px \u00b7 ' + formatPercent(entry.percent)
          : entry.reason || 'dimensions changed';
    } else if (entry.reason) {
      pixel = entry.reason;
    }
    card.uid = localUid;

    var head =
      '<div class="card-head">' +
      '<h3 class="card-title" id="title-' +
      localUid +
      '"><button type="button" class="card-toggle" aria-expanded="' +
      (expanded ? 'true' : 'false') +
      '" aria-controls="' +
      bodyId +
      '" aria-label="' +
      esc((expanded ? 'Collapse ' : 'Expand ') + card.key) +
      '"><span class="chevron" aria-hidden="true"></span><span class="status-dot" aria-hidden="true"></span><span class="card-id">' +
      esc(entry.id) +
      '</span></button></h3>' +
      '<span class="badge ' +
      entry.status +
      '">' +
      STATUS_LABELS[entry.status] +
      '</span><span class="project-badge">' +
      esc(card.project) +
      '</span><span class="pixel-note">' +
      esc(pixel) +
      '</span>' +
      '<div class="card-modes" role="group" aria-label="' +
      esc('View mode for ' + card.key) +
      '">' +
      modeButtonsHtml('side') +
      '</div>' +
      '</div>';

    var body =
      '<div class="card-body" id="' +
      bodyId +
      '"' +
      (expanded ? '' : ' hidden') +
      '>' +
      fadeControlsHtml(card) +
      '<div class="stage stage-side" data-pane="side">' +
      shotHtml('before', entry, card.project) +
      shotHtml('after', entry, card.project) +
      '</div>' +
      '<div class="stage stage-slider" data-pane="slider">' +
      sliderHtml(entry, card.project) +
      '</div>' +
      '<div class="stage stage-diff" data-pane="diff">' +
      diffHtml(entry, card.project) +
      '</div>' +
      '<div class="stage stage-fade" data-pane="fade">' +
      fadeHtml(entry, card.project) +
      '</div>' +
      '</div>';

    return (
      '<article class="card mode-side' +
      (expanded ? '' : ' collapsed') +
      '" id="card-' +
      localUid +
      '" data-key="' +
      esc(card.key) +
      '" data-project="' +
      esc(card.project) +
      '" data-id="' +
      esc(entry.id) +
      '" data-status="' +
      entry.status +
      '" data-mode="side" data-split="50" data-fade="50" tabindex="-1" aria-labelledby="title-' +
      localUid +
      '">' +
      head +
      body +
      '</article>'
    );
  }

  function renderList() {
    listEl.innerHTML = model
      .map(function (project, projectIndex) {
        return (
          '<section class="project-section" data-project="' +
          esc(project.name) +
          '" aria-labelledby="project-heading-' +
          projectIndex +
          '"><h2 class="project-heading" id="project-heading-' +
          projectIndex +
          '"><span class="project-name">' +
          esc(project.name) +
          '</span><span class="project-count" data-project-count>' +
          project.cards.length +
          '</span></h2>' +
          project.cards
            .map(function (card) {
              return cardHtml(card);
            })
            .join('') +
          '</section>'
        );
      })
      .join('');
  }

  function treeHtml() {
    return model
      .map(function (project) {
        var groups = project.groups
          .map(function (group) {
            var links = group.cards
              .map(function (card) {
                return (
                  '<a class="tree-state" href="' +
                  esc(hashForKey(card.key)) +
                  '" data-tree-key="' +
                  esc(card.key) +
                  '" title="' +
                  esc(card.key) +
                  '"><span class="tree-dot ' +
                  card.status +
                  '" aria-hidden="true"></span><span class="tree-state-name">' +
                  esc(card.id) +
                  '</span><span class="visually-hidden">(' +
                  STATUS_LABELS[card.status] +
                  ')</span></a>'
                );
              })
              .join('');
            return (
              '<details class="tree-group" open><summary><span class="twist" aria-hidden="true"></span><span class="tree-name">' +
              esc(group.name) +
              '</span></summary><div class="tree-states">' +
              links +
              '</div></details>'
            );
          })
          .join('');
        return (
          '<details class="tree-project" open><summary><span class="twist" aria-hidden="true"></span><span class="tree-name">' +
          esc(project.name) +
          '</span></summary>' +
          groups +
          '</details>'
        );
      })
      .join('');
  }

  function renderTree() {
    treeEl.innerHTML = treeHtml();
  }

  function renderFilters() {
    filtersEl.innerHTML = FILTERS.map(function (filter) {
      return (
        '<button type="button" class="chip" data-filter="' +
        filter.key +
        '" aria-pressed="' +
        (filter.key === state.status ? 'true' : 'false') +
        '">' +
        filter.label +
        '<span class="n">' +
        filterCount(filter.key) +
        '</span></button>'
      );
    }).join('');
  }

  function filterCount(key) {
    if (key === 'all') {
      return manifest.totalScreenshots;
    }
    return manifest.totals[key] || 0;
  }

  function collectCards() {
    model.forEach(function (project) {
      project.cards.forEach(function (card) {
        card.el = document.getElementById('card-' + card.uid);
        cards.push(card);
        cardByKey.set(card.key, card);
      });
    });
  }

  function collectTree() {
    model.forEach(function (project, projectIndex) {
      project.treeEl = treeEl.children[projectIndex];
      var groupEls = project.treeEl.querySelectorAll('.tree-group');
      project.groups.forEach(function (group, groupIndex) {
        group.treeEl = groupEls[groupIndex];
        var links = group.treeEl.querySelectorAll('[data-tree-key]');
        group.cards.forEach(function (card, cardIndex) {
          card.treeLink = links[cardIndex];
          treeLinkByKey.set(card.key, card.treeLink);
        });
      });
    });
  }

  // ---------------------------------------------------------- selection

  function updateTreeActive() {
    treeLinkByKey.forEach(function (link, key) {
      var active = state.selected && state.selected.key === key;
      link.classList.toggle('active', Boolean(active));
      if (active) {
        link.setAttribute('aria-current', 'true');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  function clearSelection() {
    if (state.selected) {
      state.selected.el.classList.remove('selected');
    }
    state.selected = null;
    updateTreeActive();
  }

  function prefersReducedMotion() {
    return (
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  function scrollCardIntoView(element, behavior) {
    element.scrollIntoView({
      block: 'center',
      behavior: behavior || (prefersReducedMotion() ? 'auto' : 'smooth')
    });
  }

  function selectCard(card, options) {
    options = options || {};
    if (!card) {
      return;
    }
    if (state.selected && state.selected !== card) {
      state.selected.el.classList.remove('selected');
    }
    state.selected = card;
    card.el.classList.add('selected');
    updateTreeActive();

    if (options.updateHash !== false) {
      var hash = hashForKey(card.key);
      if (window.location.hash !== hash) {
        try {
          window.history.replaceState(null, '', hash);
        } catch (error) {
          window.location.hash = hash;
        }
      }
    }
    if (options.scroll) {
      scrollCardIntoView(card.el);
    }
  }

  // ----------------------------------------------------------- collapse

  function setCollapsed(card, collapsed) {
    card.collapsed = collapsed;
    card.el.classList.toggle('collapsed', collapsed);
    var body = card.el.querySelector('.card-body');
    if (body) {
      body.hidden = collapsed;
    }
    var toggle = card.el.querySelector('.card-toggle');
    if (toggle) {
      toggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
      toggle.setAttribute(
        'aria-label',
        (collapsed ? 'Expand ' : 'Collapse ') + card.key
      );
    }
  }

  function toggleCollapsed(card) {
    if (card) {
      setCollapsed(card, !card.collapsed);
    }
  }

  // -------------------------------------------------------------- modes

  function applyMode(card, mode) {
    MODES.forEach(function (item) {
      card.el.classList.toggle('mode-' + item.key, item.key === mode);
    });
    card.el.dataset.mode = mode;
    if (mode === 'fade') {
      ensureFadeControls(card);
    } else {
      removeFadeControls(card);
    }
    Array.prototype.forEach.call(
      card.el.querySelectorAll('.card-modes [data-mode]'),
      function (button) {
        button.setAttribute(
          'aria-pressed',
          String(button.dataset.mode === mode)
        );
      }
    );
  }

  function setSplit(card, raw) {
    var value = clamp(Math.round(raw), 0, 100);
    card.el.dataset.split = String(value);
    var frame = card.el.querySelector('.slider-frame');
    if (!frame) {
      return;
    }
    frame.style.setProperty('--split', value + '%');
    var before = frame.querySelector('.slider-before');
    var after = frame.querySelector('.slider-after');
    if (before) {
      before.style.clipPath = 'inset(0 ' + (100 - value) + '% 0 0)';
    }
    if (after) {
      after.style.clipPath = 'inset(0 0 0 ' + value + '%)';
    }
    var handle = frame.querySelector('.slider-handle');
    if (handle) {
      handle.setAttribute('aria-valuenow', String(value));
      handle.setAttribute('aria-valuetext', value + '%');
    }
  }

  function setFade(card, raw) {
    var value = clamp(Math.round(raw), 0, 100);
    card.el.dataset.fade = String(value);
    var over = card.el.querySelector('.fade-after');
    if (over) {
      over.style.opacity = String(value / 100);
    }
    var range = card.el.querySelector('[data-fade-range]');
    if (range) {
      range.value = String(value);
      range.setAttribute('aria-valuetext', value + '%');
    }
    var readout = card.el.querySelector('[data-fade-readout]');
    if (readout) {
      readout.textContent = value + '%';
    }
  }

  // ------------------------------------------------------------- slider

  function sliderValueFromEvent(frame, event) {
    var rect = frame.getBoundingClientRect();
    if (!rect.width) {
      return 50;
    }
    return ((event.clientX - rect.left) / rect.width) * 100;
  }

  function setupSlider(frame, card) {
    frame.addEventListener('pointerdown', function (event) {
      if (!card.el.classList.contains('mode-slider')) {
        return;
      }
      if (event.pointerType === 'mouse' && event.button !== 0) {
        return;
      }
      event.preventDefault();
      selectCard(card, { updateHash: true, scroll: false });
      var handle = event.target.closest('.slider-handle');
      if (handle) {
        handle.focus({ preventScroll: true });
      }
      try {
        frame.setPointerCapture(event.pointerId);
      } catch (error) {
        /* pointer capture is best-effort */
      }
      activeDrag = {
        frame: frame,
        card: card,
        pointerId: event.pointerId
      };
      frame.classList.add('dragging');
      setSplit(card, sliderValueFromEvent(frame, event));
    });

    frame.addEventListener('pointermove', function (event) {
      if (
        !activeDrag ||
        activeDrag.frame !== frame ||
        activeDrag.pointerId !== event.pointerId
      ) {
        return;
      }
      event.preventDefault();
      setSplit(card, sliderValueFromEvent(frame, event));
    });

    function endDrag(event) {
      if (
        !activeDrag ||
        activeDrag.frame !== frame ||
        activeDrag.pointerId !== event.pointerId
      ) {
        return;
      }
      activeDrag = null;
      frame.classList.remove('dragging');
      try {
        if (frame.hasPointerCapture(event.pointerId)) {
          frame.releasePointerCapture(event.pointerId);
        }
      } catch (error) {
        /* already released */
      }
    }

    frame.addEventListener('pointerup', endDrag);
    frame.addEventListener('pointercancel', endDrag);
    frame.addEventListener('lostpointercapture', function () {
      if (activeDrag && activeDrag.frame === frame) {
        activeDrag = null;
        frame.classList.remove('dragging');
      }
    });

    var handle = frame.querySelector('.slider-handle');
    if (handle) {
      handle.addEventListener('keydown', function (event) {
        var step = event.shiftKey ? 10 : 5;
        var value = Number(card.el.dataset.split);
        var handled = true;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
          value -= step;
        } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
          value += step;
        } else if (event.key === 'Home') {
          value = 0;
        } else if (event.key === 'End') {
          value = 100;
        } else {
          handled = false;
        }
        if (handled) {
          event.preventDefault();
          event.stopPropagation();
          setSplit(card, value);
          selectCard(card, { updateHash: true, scroll: false });
        }
      });
    }
  }

  function setupCards() {
    cards.forEach(function (card) {
      Array.prototype.forEach.call(
        card.el.querySelectorAll('.slider-frame'),
        function (frame) {
          setupSlider(frame, card);
        }
      );
    });
  }

  // ------------------------------------------------------------ filters

  function isCardVisible(card) {
    return !card.el.hidden && !card.el.closest('[hidden]');
  }

  function applyFilters() {
    var query = state.query.trim().toLowerCase();
    var anyVisible = false;

    model.forEach(function (project) {
      var projectVisible = 0;
      project.groups.forEach(function (group) {
        var groupVisible = 0;
        group.cards.forEach(function (card) {
          var statusOk =
            state.status === 'all' || card.status === state.status;
          var queryOk = !query || card.id.toLowerCase().indexOf(query) !== -1;
          var show = statusOk && queryOk;
          card.el.hidden = !show;
          card.el.dataset.filterVisible = show ? '1' : '0';
          card.visible = show;
          if (card.treeLink) {
            card.treeLink.hidden = !show;
          }
          if (show) {
            groupVisible += 1;
          }
        });
        if (group.treeEl) {
          group.treeEl.hidden = groupVisible === 0;
        }
        projectVisible += groupVisible;
      });
      if (project.treeEl) {
        project.treeEl.hidden = projectVisible === 0;
      }
      if (project.el) {
        project.el.hidden = projectVisible === 0;
        project.el.querySelector('[data-project-count]').textContent =
          String(projectVisible);
      }
      if (projectVisible > 0) {
        anyVisible = true;
      }
    });

    if (state.selected && state.selected.el.hidden) {
      clearSelection();
    }
    treeEmptyEl.hidden = anyVisible;
    emptyEl.hidden = anyVisible;
  }

  function setStatus(status) {
    state.status = status;
    Array.prototype.forEach.call(
      filtersEl.querySelectorAll('[data-filter]'),
      function (button) {
        button.setAttribute(
          'aria-pressed',
          String(button.dataset.filter === status)
        );
      }
    );
    applyFilters();
  }

  function resetFilters() {
    state.status = 'all';
    state.query = '';
    searchEl.value = '';
    Array.prototype.forEach.call(
      filtersEl.querySelectorAll('[data-filter]'),
      function (button) {
        button.setAttribute(
          'aria-pressed',
          String(button.dataset.filter === 'all')
        );
      }
    );
    applyFilters();
  }

  // ---------------------------------------------------------- deep links

  function revealByKey(key) {
    if (!key) {
      return;
    }
    var card = cardByKey.get(key);
    if (!card) {
      return;
    }
    if (card.el.hidden) {
      resetFilters();
    }
    setCollapsed(card, false);
    selectCard(card, { updateHash: true, scroll: false });
    card.el.classList.remove('target');
    void card.el.offsetWidth;
    card.el.classList.add('target');
    // Expanding a card changes page height; wait two frames so the scroll
    // target is measured against the final layout.
    window.requestAnimationFrame(function () {
      window.requestAnimationFrame(function () {
        scrollCardIntoView(card.el, 'auto');
      });
    });
  }

  function revealByHash() {
    var key = keyFromHash();
    if (key) {
      revealByKey(key);
    }
  }

  function move(direction) {
    var visible = cards.filter(isCardVisible);
    if (!visible.length) {
      return;
    }
    var current = state.selected ? visible.indexOf(state.selected) : -1;
    var next;
    if (current === -1) {
      next = direction > 0 ? 0 : visible.length - 1;
    } else {
      next = (current + direction + visible.length) % visible.length;
    }
    var card = visible[next];
    selectCard(card, { updateHash: true, scroll: true });
    card.el.focus({ preventScroll: true });
  }

  // --------------------------------------------------------------- init

  function updateHeaderHeight() {
    var header = document.querySelector('.page-header');
    if (!header) {
      return;
    }
    document.documentElement.style.setProperty(
      '--header-height',
      Math.ceil(header.getBoundingClientRect().height) + 'px'
    );
  }

  renderShell();
  updateHeaderHeight();
  window.addEventListener('resize', updateHeaderHeight);
  if (window.ResizeObserver) {
    var headerEl = document.querySelector('.page-header');
    if (headerEl) {
      new ResizeObserver(updateHeaderHeight).observe(headerEl);
    }
  }
  model = buildModel();
  renderFilters();
  renderList();
  renderTree();
  collectCards();
  collectTree();
  model.forEach(function (project, projectIndex) {
    project.el = listEl.children[projectIndex];
  });
  setupCards();
  applyFilters();
  revealByHash();

  // Delegated so the lazily created Fade range needs no extra wiring.
  document.addEventListener('input', function (event) {
    var range = event.target.closest
      ? event.target.closest('[data-fade-range]')
      : null;
    if (!range) {
      return;
    }
    var rangeCardEl = range.closest('.card');
    var rangeCard = rangeCardEl
      ? cardByKey.get(rangeCardEl.dataset.key)
      : null;
    if (rangeCard) {
      selectCard(rangeCard, { updateHash: true, scroll: false });
      setFade(rangeCard, Number(range.value));
    }
  });

  document.addEventListener('click', function (event) {
    var filter = event.target.closest('[data-filter]');
    if (filter) {
      setStatus(filter.dataset.filter);
      return;
    }
    var treeLink = event.target.closest('[data-tree-key]');
    if (treeLink) {
      event.preventDefault();
      revealByKey(treeLink.dataset.treeKey);
      if (window.matchMedia('(max-width: 999px)').matches) {
        sidebarEl.classList.remove('open');
        treeToggle.setAttribute('aria-expanded', 'false');
      }
      return;
    }
    var cardToggle = event.target.closest('.card-toggle');
    if (cardToggle) {
      var toggleEl = cardToggle.closest('.card');
      var toggleCard = toggleEl ? cardByKey.get(toggleEl.dataset.key) : null;
      if (toggleCard) {
        selectCard(toggleCard, { updateHash: true, scroll: false });
        toggleCollapsed(toggleCard);
      }
      return;
    }
    var cardMode = event.target.closest('.card-modes [data-mode]');
    if (cardMode) {
      var modeEl = cardMode.closest('.card');
      var modeCard = modeEl ? cardByKey.get(modeEl.dataset.key) : null;
      if (modeCard) {
        applyMode(modeCard, cardMode.dataset.mode);
        selectCard(modeCard, { updateHash: true, scroll: false });
      }
      return;
    }
    var cardEl = event.target.closest('.card');
    if (
      cardEl &&
      !event.target.closest('button, input, label, a, summary, .slider-handle')
    ) {
      var clicked = cardByKey.get(cardEl.dataset.key);
      if (clicked) {
        selectCard(clicked, { updateHash: true, scroll: false });
      }
    }
  });

  treeToggle.addEventListener('click', function () {
    var open = sidebarEl.classList.toggle('open');
    treeToggle.setAttribute('aria-expanded', String(open));
  });

  searchEl.addEventListener('input', function () {
    state.query = searchEl.value;
    applyFilters();
  });

  searchEl.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') {
      searchEl.value = '';
      state.query = '';
      applyFilters();
    }
  });

  window.addEventListener('hashchange', revealByHash);

  document.addEventListener('keydown', function (event) {
    if (event.metaKey || event.ctrlKey || event.altKey) {
      return;
    }
    var inRange = Boolean(
      event.target.closest && event.target.closest('input[type="range"]')
    );
    if (
      event.target.closest &&
      event.target.closest(
        'input, textarea, select, [contenteditable="true"]'
      ) &&
      !inRange
    ) {
      return;
    }
    var key = event.key;
    if (
      inRange &&
      (key === 'j' ||
        key === 'k' ||
        key === 'ArrowDown' ||
        key === 'ArrowUp' ||
        key === 'Enter')
    ) {
      // The range handles its own arrow keys; keep selection keys out.
      return;
    }
    if (key === 'j' || key === 'ArrowDown') {
      event.preventDefault();
      move(1);
    } else if (key === 'k' || key === 'ArrowUp') {
      event.preventDefault();
      move(-1);
    } else if (key === 'Enter') {
      // Toggle the selected card only. A focused toggle button handles its
      // own Enter through the native click, so ignore interactive targets
      // here to avoid a double toggle.
      if (
        state.selected &&
        !(
          event.target.closest &&
          event.target.closest(
            'button, a, input, summary, [role="slider"], textarea, select'
          )
        )
      ) {
        event.preventDefault();
        toggleCollapsed(state.selected);
      }
    } else if (key >= '1' && key <= '4') {
      if (state.selected) {
        event.preventDefault();
        applyMode(state.selected, MODES[Number(key) - 1].key);
      }
    } else if (key === 'h' || key === 'H' || key === 'l' || key === 'L') {
      var selected = state.selected;
      if (
        selected &&
        (selected.el.classList.contains('mode-slider') ||
          selected.el.classList.contains('mode-fade'))
      ) {
        event.preventDefault();
        var delta = key.toLowerCase() === 'l' ? 5 : -5;
        if (selected.el.classList.contains('mode-slider')) {
          setSplit(selected, Number(selected.el.dataset.split) + delta);
        } else {
          setFade(selected, Number(selected.el.dataset.fade) + delta);
        }
      }
    } else if (key === 'f' || key === 'F') {
      event.preventDefault();
      setStatus(state.status === 'changed' ? 'all' : 'changed');
    }
  });
})();
