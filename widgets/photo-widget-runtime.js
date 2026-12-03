/* Canonical standalone photo-widget runtime. Page-local data contracts remain distinct. */
  (function () {
    var me = document.currentScript;
    // Only the established page-specific presentation and key sets differ.
    var variants = {
      pw: {
        keys: ['pwImg1', 'pwImg2', 'pwName1', 'pwName2'], defaultText: '名字',
        warning: '双人卡片照片或名字数据无法读取，已暂停保存。请先导出备份，再明确重置。',
        reset: '明确重置双人卡片数据',
        confirm: '这会删除本机保存的两张头像和名字，且不可撤销。建议先导出备份。确定重置吗？',
        failed: '重置失败：浏览器未能删除双人卡片数据。'
      },
      pl: {
        keys: ['plImg1', 'plImg2', 'plTxt'], defaultText: '写点什么',
        warning: '拍立得照片或文字数据无法读取，已暂停保存。请先导出备份，再明确重置。',
        reset: '明确重置拍立得数据',
        confirm: '这会删除本机保存的两张照片和文字，且不可撤销。建议先导出备份。确定重置吗？',
        failed: '重置失败：浏览器未能删除拍立得数据。'
      },
      dc: {
        keys: ['dcImg1', 'dcImg2'],
        warning: '拼贴照片数据无法读取，已暂停文字和照片保存。请先导出备份，再明确重置。',
        reset: '明确重置拼贴数据',
        confirm: '这会删除本机保存的两张拼贴照片，且不可撤销。建议先导出备份。确定重置吗？',
        failed: '重置失败：浏览器未能删除拼贴数据。'
      }
    };
    var kind = me && me.dataset.photoWidget, config = variants[kind];
    if (!Object.prototype.hasOwnProperty.call(variants, kind)) return;
    var root = me.previousElementSibling && me.previousElementSibling.previousElementSibling;
    if (!root || !root.classList.contains(kind)) root = document.querySelector('.' + kind);
    if (!root) return;
    var storageReadable = true, warning = null, uploadEpoch = 0;
    function validImage(value) {
      return typeof value === 'string' && value.length <= 3 * 1024 * 1024 &&
        /^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=\s]+$/i.test(value);
    }
    function showWarning() {
      uploadEpoch++; // Invalidate pending uploads when storage becomes unsafe.
      if (!warning) {
        warning = document.createElement('div'); warning.className = kind + '-storage-warning';
        if (kind === 'dc') warning.setAttribute('data-widget-storage-warning', '');
        var text = document.createElement('span');
        text.textContent = config.warning;
        var reset = document.createElement('button'); reset.type = 'button'; reset.textContent = config.reset;
        reset.addEventListener('click', function () {
          if (!confirm(config.confirm)) return;
          uploadEpoch++; // An accepted reset must not resurrect an earlier selection.
          try {
            config.keys.forEach(function (key) { localStorage.removeItem(key); });
            storageReadable = true;
            root.querySelectorAll('input[type=file]').forEach(function (input) { input.disabled = false; });
            root.querySelectorAll('[contenteditable]').forEach(function (el) {
              el.contentEditable = 'true';
              if (kind === 'pw') el.textContent = config.defaultText;
            });
            root.querySelectorAll('.photo').forEach(function (ph) { ph.style.backgroundImage = ''; });
            if (kind === 'pl') root.querySelector('.cap').textContent = config.defaultText;
            warning.remove(); warning = null;
          } catch (e) { text.textContent = config.failed; }
        });
        warning.append(text, reset); root.append(warning);
      }
      root.querySelectorAll('input[type=file]').forEach(function (input) { input.disabled = true; });
      root.querySelectorAll('[contenteditable]').forEach(function (el) { el.contentEditable = 'false'; });
    }
    function read(key, image) {
      if (!storageReadable) return null;
      try {
        var value = localStorage.getItem(key);
        if (image && value !== null && value !== '' && !validImage(value)) throw new Error('invalid image record');
        return value;
      } catch (e) { storageReadable = false; return null; }
    }
    function save(key, value) {
      if (!storageReadable) return false;
      try { localStorage.setItem(key, value); return true; }
      catch (e) { storageReadable = false; showWarning(); return false; }
    }
    root.querySelectorAll('[contenteditable]').forEach(function (el) {
      var value = read(el.dataset.k, false);
      if (value !== null && value !== '') el.textContent = value;
      el.addEventListener('input', function () { save(el.dataset.k, el.textContent); });
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
      el.addEventListener('paste', function (e) {
        e.preventDefault();
        var text = (e.clipboardData || window.clipboardData).getData('text').replace(/\s+/g, ' ');
        document.execCommand('insertText', false, text);
      });
    });
    root.querySelectorAll('.photo').forEach(function (ph) {
      var input = ph.querySelector('input'), key = ph.dataset.k, saved = read(key, true);
      if (saved) ph.style.backgroundImage = 'url(' + saved + ')';
      var selection = 0;
      input.addEventListener('change', function () {
        if (!storageReadable) return;
        var file = input.files && input.files[0];
        if (!file) return;
        var ticket = ++selection, epoch = uploadEpoch;
        function current() { return storageReadable && epoch === uploadEpoch && ticket === selection; }
        function show(url) { if (current() && save(key, url)) ph.style.backgroundImage = 'url(' + url + ')'; }
        var reader = new FileReader();
        reader.onload = function () {
          if (!current()) return;
          if (file.size <= 1024 * 1024) { show(reader.result); return; }
          var img = new Image();
          img.onload = function () {
            if (!current()) return;
            var scale = Math.min(1, 1200 / Math.max(img.width, img.height));
            var canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * scale); canvas.height = Math.round(img.height * scale);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            show(canvas.toDataURL('image/jpeg', 0.92));
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(file);
      });
    });
    if (!storageReadable) showWarning();
  })();
