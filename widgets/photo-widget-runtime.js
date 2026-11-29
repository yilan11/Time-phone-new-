(function () {
    var me = document.currentScript;
    var root = (me && me.previousElementSibling && me.previousElementSibling.previousElementSibling) || document.querySelector('.pw, .pl, .dc');
    function save(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
    function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }

    // 文字：点击修改，自动保存；回车结束编辑；粘贴只保留纯文字
    root.querySelectorAll('[contenteditable]').forEach(function (el) {
      var v = load(el.dataset.k);
      if (v !== null && v !== '') el.textContent = v;
      el.addEventListener('input', function () { save(el.dataset.k, el.textContent); });
      el.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); el.blur(); } });
      el.addEventListener('paste', function (e) {
        e.preventDefault();
        var t = (e.clipboardData || window.clipboardData).getData('text').replace(/\s+/g, ' ');
        document.execCommand('insertText', false, t);
      });
    });

    // 照片：点击导入；1MB 以内存原图，更大的按比例缩小（最长边 1200）
    root.querySelectorAll('.photo').forEach(function (ph) {
      var input = ph.querySelector('input'), k = ph.dataset.k, saved = load(k);
      if (saved) ph.style.backgroundImage = 'url(' + saved + ')';
      function show(url) { ph.style.backgroundImage = 'url(' + url + ')'; save(k, url); }
      input.addEventListener('change', function () {
        var f = input.files && input.files[0];
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function () {
          if (f.size <= 1024 * 1024) { show(reader.result); return; }
          var img = new Image();
          img.onload = function () {
            var s = Math.min(1, 1200 / Math.max(img.width, img.height));
            var c = document.createElement('canvas');
            c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            show(c.toDataURL('image/jpeg', 0.92));
          };
          img.src = reader.result;
        };
        reader.readAsDataURL(f);
      });
    });
  })();
