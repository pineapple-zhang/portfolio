/* ==========================================================================
   software.js — 软件开发页交互
   --------------------------------------------------------------------------
   就两件事：
     1. 「亮点展开看」：左侧功能胶囊切换右侧视频 / 截图，同时展开说明。
     2. 视频只在面板进入视口、且当前是总览时播放；切走或滚出就暂停。
   系统开了「减弱动态效果」或浏览器省流量模式时，不自动播，停在封面上；
   用户点「观看影片」属于主动操作，仍会播放。
   ========================================================================== */

(function () {
  'use strict';

  var panel = document.querySelector('.sd-panel');
  if (!panel) return;

  var chips = [].slice.call(panel.querySelectorAll('.sd-chip[data-view]'));
  var medias = [].slice.call(panel.querySelectorAll('.sd-media[data-media]'));
  var videos = [].slice.call(panel.querySelectorAll('video.sd-media'));
  var endImg = panel.querySelector('.sd-endimg');   /* 总览播完定格的那张图 */
  var ov = null;
  videos.forEach(function (v) {
    if (v.getAttribute('data-media') === '0') ov = v;
  });
  var current = -1;   /* -1 = 没点开任何一项，面板保持默认的影片状态 */

  /* 总览只放一遍：播完淡入定格图；再播时把图收掉 */
  if (ov && endImg) {
    ov.addEventListener('ended', function () {
      endImg.classList.add('is-on');
    });
    ov.addEventListener('play', function () {
      endImg.classList.remove('is-on');
    });
  }

  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var saveData = navigator.connection && navigator.connection.saveData;
  var canAutoPlay = !still && !saveData;
  var panelVisible = false;
  var introPlayed = false;
  var chipsHidden = false;

  function playVideo(v) {
    if (!v || !v.play) return;
    var p = v.play();
    if (p && p.catch) p.catch(function () {});
  }

  /* 五个画面各是一段录屏：只让当前这一项在面板可见时播放，其余暂停 */
  function activeMedia() {
    return current >= 0 ? current : 0;
  }

  function syncVideos() {
    var active = activeMedia();
    videos.forEach(function (v) {
      var idx = Number(v.getAttribute('data-media'));
      /* 总览放完就停在定格图上，滚出去再滚回来不重播，只有切功能才会重放 */
      var endedStill = idx === 0 && v.ended;
      if (panelVisible && canAutoPlay && idx === active && !endedStill) playVideo(v);
      else if (!v.paused) v.pause();
    });
  }

  /* 面板一露头就把胶囊收起来，等整块进屏幕再放动画，
     免得用户先看到静态胶囊、再眼看着它们消失 */
  function hideChips() {
    if (chipsHidden || still || !Element.prototype.animate) return;
    var list = panel.querySelector('.sd-panel__list');
    var all = [].slice.call(panel.querySelectorAll('.sd-chip'));
    if (!list || !all.length) return;
    chipsHidden = true;
    list.style.pointerEvents = 'none';
    all.forEach(function (chip) {
      var label = chip.querySelector('.sd-chip__label');
      var icon = chip.querySelector('.sd-chip__icon');
      chip.style.opacity = '0';
      chip.style.transformOrigin = '50% 50%';
      if (label) label.style.opacity = '0';
      if (icon) icon.style.opacity = '0';
    });
  }

  function showChips() {
    if (!chipsHidden) return;
    chipsHidden = false;
    var list = panel.querySelector('.sd-panel__list');
    [].slice.call(panel.querySelectorAll('.sd-chip')).forEach(function (chip) {
      var label = chip.querySelector('.sd-chip__label');
      var icon = chip.querySelector('.sd-chip__icon');
      chip.style.opacity = '';
      chip.style.transform = '';
      if (label) label.style.opacity = '';
      if (icon) icon.style.opacity = '';
    });
    if (list) list.style.pointerEvents = '';
  }

  function introChips() {
    if (introPlayed) return;
    introPlayed = true;
    if (still || !Element.prototype.animate) return;

    hideChips();

    var list = panel.querySelector('.sd-panel__list');
    var all = [].slice.call(panel.querySelectorAll('.sd-chip'));
    if (!list || !all.length) return;

    list.style.position = 'relative';

    var BALL = 44;

    /* 球停在胶囊列的水平中线上，后面分裂就是笔直地上下飞 */
    var lr0 = list.getBoundingClientRect();
    var pr = panel.getBoundingClientRect();
    var mid = all[Math.floor(all.length / 2)].getBoundingClientRect();
    var seedX = Math.round(mid.left + mid.width / 2 - lr0.left);
    /* 起点尽量往左拉出可见的右移距离，但别飞出面板 */
    var startX = Math.max(seedX - 112, pr.left + 12 - lr0.left);
    var travel = Math.round(seedX - startX);

    /* 1. 单独一颗球，从左侧渐显、明显向右飞，停在胶囊列中间 */
    var seed = document.createElement('span');
    seed.className = 'sd-fly';
    seed.style.left = seedX + 'px';
    list.appendChild(seed);

    seed.animate([
      { opacity: 0 },
      { opacity: 1 }
    ], { duration: 180, easing: 'linear', fill: 'backwards' });

    var seedAnim = seed.animate([
      { transform: 'translate(-50%,-50%) translateX(' + (-travel) + 'px) scale(.86)' },
      { transform: 'translate(-50%,-50%) translateX(0px) scale(1)' }
    ], { duration: 680, easing: 'cubic-bezier(.45,.02,.2,1)', fill: 'backwards' });

    var arrived = 0;

    /* 2. 这颗球原地分裂成五颗，各自上下飞到自己的位置；
          到位后原地横向拉长成胶囊；文字和加号最后淡入。 */
    function split() {
      seed.remove();

      /* 球贴在列表里，跟着列表一起动；分裂这一刻按列表当前的位置取原点 */
      var lr = list.getBoundingClientRect();
      var baseX = lr.left + seedX;
      var baseY = lr.top + lr.height / 2;

      var targets = all.map(function (chip) {
        var r = chip.getBoundingClientRect();
        return {
          chip: chip,
          sx: Math.min(1, BALL / r.width),
          sy: Math.min(1, BALL / r.height),
          dx: Math.round(baseX - (r.left + r.width / 2)),
          dy: Math.round(baseY - (r.top + r.height / 2))
        };
      });

      targets.forEach(function (t, i) {
        var anim = t.chip.animate([
          {
            opacity: 1,
            backgroundColor: '#6A6A71',
            transform: 'translate(' + t.dx + 'px,' + t.dy + 'px) scale(' + t.sx + ',' + t.sy + ')',
            borderRadius: '50%',
            easing: 'cubic-bezier(.18,.86,.3,1)'
          },
          {
            opacity: 1,
            backgroundColor: '#434347',
            transform: 'translate(' + t.dx + 'px,0px) scale(' + t.sx + ',' + t.sy + ')',
            borderRadius: '50%',
            offset: .62,
            easing: 'cubic-bezier(.3,.86,.32,1)'
          },
          {
            opacity: 1,
            backgroundColor: '#2C2C2E',
            transform: 'translate(0px,0px) scale(1,1)',
            borderRadius: '999px'
          }
        ], {
          duration: 660,
          delay: Math.abs(i - 2) * 28,
          fill: 'backwards'
        });

        anim.addEventListener('finish', function () {
          var label = t.chip.querySelector('.sd-chip__label');
          var icon = t.chip.querySelector('.sd-chip__icon');
          t.chip.style.opacity = '';
          t.chip.style.transform = '';
          if (label) label.style.opacity = '';
          if (icon) icon.style.opacity = '';
          arrived++;
          if (arrived >= targets.length) list.style.pointerEvents = '';
        });
      });
    }

    seedAnim.addEventListener('finish', function () {
      /* 停稳一下再分裂 */
      setTimeout(split, 140);
    });
  }

  /* 展开：量出胶囊和卡片两种尺寸，宽度、高度、圆角一起补间，内容最后淡入。
     下面是滚动时不再跳动的关键——所有尺寸都先量再动，不在动画里改 display。 */
  function expandChip(chip) {
    var detail = chip.querySelector('.sd-chip__detail');
    var r0, r1, anim;

    if (still || !Element.prototype.animate) {
      chip.classList.add('is-open');
      chip.style.width = '';
      chip.style.height = '';
      chip.style.overflow = '';
      if (detail) { detail.style.width = ''; detail.style.flex = ''; }
      return;
    }

    r0 = chip.getBoundingClientRect();
    var rad0 = Math.min(parseFloat(getComputedStyle(chip).borderTopLeftRadius) || 0,
                        r0.height / 2);
    if (chip.__sdAnim) { chip.__sdAnim.cancel(); chip.__sdAnim = null; }
    if (detail && detail.__sdAnim) { detail.__sdAnim.cancel(); detail.__sdAnim = null; }

    chip.classList.add('is-open');
    chip.style.width = '';
    chip.style.height = '';
    /* 文字宽度先锁成最终宽度，动画过程中就不会因为变宽反复重排断行 */
    if (detail) {
      var dw = detail.getBoundingClientRect().width;
      detail.style.flex = '0 0 auto';
      detail.style.width = dw + 'px';
    }
    r1 = chip.getBoundingClientRect();

    chip.style.width = r0.width + 'px';
    chip.style.height = r0.height + 'px';
    chip.style.overflow = 'hidden';
    void chip.offsetWidth;

    if (detail) {
      detail.__sdAnim = detail.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 240, delay: 300, easing: 'ease-out', fill: 'both'
      });
    }

    anim = chip.animate([
      { width: r0.width + 'px', height: r0.height + 'px', borderRadius: rad0 + 'px' },
      { width: r1.width + 'px', height: r1.height + 'px', borderRadius: '18px' }
    ], { duration: 540, easing: 'cubic-bezier(.4,0,.2,1)' });
    chip.__sdAnim = anim;

    anim.addEventListener('finish', function () {
      chip.__sdAnim = null;
      chip.style.width = '';
      chip.style.height = '';
      chip.style.overflow = '';
      if (detail) {
        detail.style.width = '';
        detail.style.flex = '';
      }
    });
  }

  /* 收起：反向做一遍，动画结束才真正摘掉展开态 */
  function collapseChip(chip) {
    var detail = chip.querySelector('.sd-chip__detail');
    var r0, r1, anim;

    if (still || !Element.prototype.animate) {
      chip.classList.remove('is-open');
      chip.style.width = '';
      chip.style.height = '';
      chip.style.overflow = '';
      if (detail) { detail.style.width = ''; detail.style.flex = ''; }
      return;
    }

    r0 = chip.getBoundingClientRect();
    var rad0 = Math.min(parseFloat(getComputedStyle(chip).borderTopLeftRadius) || 0,
                        r0.height / 2);
    if (chip.__sdAnim) { chip.__sdAnim.cancel(); chip.__sdAnim = null; }
    if (detail && detail.__sdAnim) { detail.__sdAnim.cancel(); detail.__sdAnim = null; }

    /* 收起时也锁住文字宽度，卡片变窄的过程中文字不会重新断行 */
    var dw = detail ? detail.getBoundingClientRect().width : 0;

    chip.classList.remove('is-open');
    chip.style.width = '';
    chip.style.height = '';
    r1 = chip.getBoundingClientRect();

    chip.classList.add('is-open');
    if (detail) {
      detail.style.flex = '0 0 auto';
      detail.style.width = dw + 'px';
    }
    chip.style.width = r0.width + 'px';
    chip.style.height = r0.height + 'px';
    chip.style.overflow = 'hidden';
    void chip.offsetWidth;

    if (detail) {
      detail.__sdAnim = detail.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 220, delay: 140, easing: 'linear', fill: 'both'
      });
    }

    anim = chip.animate([
      { width: r0.width + 'px', height: r0.height + 'px', borderRadius: rad0 + 'px' },
      { width: r1.width + 'px', height: r1.height + 'px', borderRadius: (r1.height / 2) + 'px' }
    ], { duration: 420, easing: 'cubic-bezier(.4,0,.2,1)' });
    chip.__sdAnim = anim;

    anim.addEventListener('finish', function () {
      var head = [chip.querySelector('.sd-chip__icon'),
                  chip.querySelector('.sd-chip__label')];
      chip.__sdAnim = null;
      chip.classList.remove('is-open');
      chip.style.width = '';
      chip.style.height = '';
      chip.style.overflow = '';
      if (detail) {
        detail.style.width = '';
        detail.style.flex = '';
      }
      /* 收干净了再把图标和标题淡回来，别硬蹦出来 */
      head.forEach(function (el) {
        if (el) el.animate([{ opacity: 0 }, { opacity: 1 }],
          { duration: 160, easing: 'ease-out' });
      });
    });
  }

  function setView(index) {
    var prev = current;
    var active = index >= 0 ? index : 0;
    var n, v;

    if (prev !== index) {
      /* 旧的那项先收，新的那项同时展开，中间不留空档 */
      for (n = 0; n < chips.length; n++) {
        v = Number(chips[n].getAttribute('data-view'));
        if (v === prev) collapseChip(chips[n]);
        else if (v === index) expandChip(chips[n]);
      }
    }

    current = index;

    /* 切到别的功能时把定格图收掉，别盖住别的视频；
       从别的功能切回总览时，从头再放一遍 */
    if (endImg) {
      if (active !== 0) endImg.classList.remove('is-on');
      else if (prev !== index) {
        endImg.classList.remove('is-on');
        if (ov) ov.currentTime = 0;
      }
    }

    for (n = 0; n < chips.length; n++) {
      v = Number(chips[n].getAttribute('data-view'));
      chips[n].setAttribute('aria-pressed', v === index ? 'true' : 'false');
    }

    for (n = 0; n < medias.length; n++) {
      medias[n].classList.toggle('is-on', Number(medias[n].getAttribute('data-media')) === active);
    }

    syncVideos();
  }

  for (var c = 0; c < chips.length; c++) {
    chips[c].addEventListener('click', function () {
      var idx = Number(this.getAttribute('data-view'));
      /* 再点一次已展开的那项 = 收起详情，回到默认影片状态 */
      setView(current === idx ? -1 : idx);
    });
  }

  if ('IntersectionObserver' in window) {
    var introArmed = false;      /* 胶囊已经收起来，等面板整块露出 */
    var introScheduled = false;
    var introSkipped = false;

    var io = new IntersectionObserver(function (entries) {
      var entry = entries[0];
      panelVisible = entry.isIntersecting;

      /* 胶囊入场只在整块面板都进了屏幕之后才播；
         面板比视口还高时（很矮的窗口）退一步，露出九成即可。 */
      if (!introPlayed && !introSkipped) {
        if (entry.isIntersecting) {
          if (!introArmed) { introArmed = true; hideChips(); }
          var r = panel.getBoundingClientRect();
          var vh0 = window.innerHeight;
          var shown = Math.min(r.bottom, vh0) - Math.max(r.top, 0);
          var vis = r.height > 0 ? shown / r.height : 0;
          if (vis >= 0.9 && !introScheduled) {
            introScheduled = true;
            setTimeout(introChips, 140);
          }
        } else if (introArmed && !introScheduled) {
          /* 还没等到完整露出就划过去了：恢复静态胶囊，别留一个空列 */
          introSkipped = true;
          showChips();
        }
      }

      syncVideos();
    }, { threshold: [0, 0.15, 0.3, 0.5, 0.7, 0.85, 0.92, 0.97, 1] });

    io.observe(panel);

    /* 兜底：用户停在面板露出大半的位置不滚了，也把动画放出来，
       免得左边一直空着。完全没停稳时不会触发。 */
    var idleTimer = 0;
    window.addEventListener('scroll', function () {
      if (introPlayed || introSkipped || !introArmed) return;
      clearTimeout(idleTimer);
      idleTimer = setTimeout(function () {
        if (introPlayed || introSkipped || introScheduled) return;
        var r = panel.getBoundingClientRect();
        var vh = window.innerHeight;
        var shown = Math.min(r.bottom, vh) - Math.max(r.top, 0);
        if (r.height > 0 && shown / r.height >= 0.7) {
          introScheduled = true;
          introChips();
        }
      }, 900);
    }, { passive: true });
  }
})();
