/**
 * Behaviour for the Joomla! API documentation and the static pages of api.joomla.org.
 *
 * This replaces template.js, jQuery and Bootstrap's JavaScript for pages built with the current template.
 * template.js and the jQuery/Bootstrap files are kept because documentation built with older templates
 * still loads them from https://api.joomla.org/js/.
 */
(function (window, document) {
    'use strict';


    document.documentElement.classList.add('api-js');

    function each(selector, callback, context) {
        var elements;

        try {
            elements = (context || document).querySelectorAll(selector);
        } catch (e) {
            return;
        }

        Array.prototype.forEach.call(elements, callback);
    }

    function setDisplayed(element, displayed) {
        element.style.display = displayed ? '' : 'none';
    }

    /*
     * Dropdowns (Bootstrap 5 markup): a [data-bs-toggle="dropdown"] shows the .dropdown-menu next to it.
     */
    function closeDropdowns(except) {
        each('[data-bs-toggle="dropdown"].show', function (toggle) {
            if (toggle !== except) {
                toggle.classList.remove('show');
                toggle.setAttribute('aria-expanded', 'false');
                toggle.parentNode.querySelector('.dropdown-menu').classList.remove('show');
            }
        });
    }

    function toggleDropdown(toggle) {
        var menu = toggle.parentNode.querySelector('.dropdown-menu');
        var open = !toggle.classList.contains('show');

        closeDropdowns(toggle);
        toggle.classList.toggle('show', open);
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');

        if (menu) {
            // Without Popper, Bootstrap positions the menu with CSS when data-bs-popper="static" is set
            menu.setAttribute('data-bs-popper', 'static');
            menu.classList.toggle('show', open);
        }
    }

    /*
     * Collapse (Bootstrap 5 markup): a [data-bs-toggle="collapse"] toggles "show" on its data-bs-target.
     */
    function toggleCollapse(toggle) {
        var open = false;

        each(toggle.getAttribute('data-bs-target'), function (target) {
            open = target.classList.toggle('show');
        });
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    /*
     * Filter buttons: a pressed button shows the elements it stands for.
     */
    function isPressed(group, name) {
        var button = group.querySelector('.btn.' + name);

        return !button || button.classList.contains('active');
    }

    function applyTypeFilter() {
        var group = document.querySelector('.btn-group.type-filter');

        if (!group) {
            return;
        }

        ['critical', 'error', 'notice'].forEach(function (type) {
            var shown = isPressed(group, type);

            each('tr.' + type, function (row) {
                setDisplayed(row, shown);
            });
        });
    }

    function toggleFilterButton(button) {
        var pressed = !button.classList.contains('active');

        button.classList.toggle('active', pressed);
        button.setAttribute('aria-pressed', pressed ? 'true' : 'false');
        applyTypeFilter();
    }

    /*
     * Sticky navigation, as on the other joomla.org sites: from the "sm" breakpoint on, the menu and the
     * sub navigation stick to the top; the sub navigation sits below the menu. --api-sticky-top is the
     * height of both, used by the sticky columns of the documentation pages.
     */
    function initStickyNavigation() {
        var menu = document.getElementById('mega-menu');
        var subnav = document.querySelector('.subnav-wrapper');

        function update() {
            var sticky = window.matchMedia('(min-width: 576px)').matches;
            var menuHeight = menu ? menu.offsetHeight : 0;

            if (subnav) {
                subnav.style.top = sticky ? menuHeight + 'px' : '';
            }

            document.documentElement.style.setProperty(
                '--api-sticky-top',
                (sticky ? menuHeight + (subnav ? subnav.offsetHeight : 0) : 0) + 'px'
            );
        }

        update();
        window.addEventListener('resize', update);
    }

    /*
     * API search: the template writes all elements to search-index.js as [name, FQSEN, type, URL];
     * it is loaded the first time the search field gets focus.
     */
    var SEARCH_TYPES = {
        n: {label: 'namespace', weight: 0},
        c: {label: 'class', weight: 0},
        i: {label: 'interface', weight: 0},
        t: {label: 'trait', weight: 0},
        e: {label: 'enum', weight: 0},
        f: {label: 'function', weight: 1}
    };
    var SEARCH_LIMIT = 20;

    /*
     * Loads a search-index.js (of this or another documentation) and passes its entries to the callback.
     */
    function loadIndex(url, callback) {
        var script = document.createElement('script');

        script.src = url;
        script.onload = function () {
            callback((window.apiSearchIndexes || {})[script.src] || []);
        };
        document.head.appendChild(script);
    }

    /*
     * The CMS documentation links the classes of the Joomla Framework to the framework documentation
     * (data-framework-url on <body>). phpDocumentor shows types it doesn't know as <abbr title="\FQSEN">;
     * those that exist in the framework documentation become links.
     */
    function initFrameworkLinks() {
        var base = document.body.getAttribute('data-framework-url');
        var types = [];

        if (!base) {
            return;
        }

        each('abbr[title]', function (abbr) {
            var name = abbr.getAttribute('title').replace(/^\\/, '');

            if (/^Joomla\\/.test(name) && !/^Joomla\\CMS\\/.test(name) && !abbr.closest('a')) {
                types.push([abbr, name]);
            }
        });

        if (!types.length) {
            return;
        }

        base = new URL(base, document.baseURI).href.replace(/\/?$/, '/');

        loadIndex(base + 'search-index.js', function (entries) {
            var urls = {};

            entries.forEach(function (entry) {
                urls[entry[1]] = entry[3];
            });

            types.forEach(function (type) {
                var url = urls[type[1]];

                if (!url) {
                    return;
                }

                var link = document.createElement('a');
                link.href = base + url;
                link.className = 'framework-link';
                link.title = type[1] + ' (Joomla Framework)';
                type[0].parentNode.insertBefore(link, type[0]);
                link.appendChild(type[0]);
            });
        });
    }

    function initSearch() {
        var form = document.getElementById('api-search');
        var input = form && form.querySelector('.api-search__input');
        var list = form && form.querySelector('.api-search__results');

        if (!input || !list) {
            return;
        }

        var index = null;
        var loading = false;
        var results = [];
        var active = -1;

        form.hidden = false;

        function load() {
            if (index || loading) {
                return;
            }

            loading = true;
            loadIndex(form.getAttribute('data-index'), function (entries) {
                index = entries;
                search();
            });
        }

        function score(entry, needle, words) {
            var name = entry[0].toLowerCase();
            var fqsen = entry[1].toLowerCase();
            var base;

            if (name === needle) {
                base = 0;
            } else if (name.indexOf(needle) === 0) {
                base = 10;
            } else if (name.indexOf(needle) !== -1) {
                base = 20;
            } else if (words.every(function (word) { return fqsen.indexOf(word) !== -1; })) {
                base = 30;
            } else {
                return -1;
            }

            return base + SEARCH_TYPES[entry[2]].weight * 3 + Math.min(fqsen.length / 40, 2);
        }

        function render() {
            list.innerHTML = '';
            active = -1;

            results.forEach(function (entry, index) {
                var item = document.createElement('li');
                var link = document.createElement('a');
                var name = document.createElement('span');
                var type = document.createElement('span');
                var fqsen = document.createElement('span');

                item.setAttribute('role', 'option');
                item.id = 'api-search-result-' + index;
                link.href = entry[3];
                // The search field keeps the focus; the arrow keys choose a result
                link.tabIndex = -1;
                name.className = 'api-search__name';
                name.textContent = entry[2] === 'f' ? entry[0] + '()' : entry[0];
                type.className = 'api-search__type';
                type.textContent = SEARCH_TYPES[entry[2]].label;
                fqsen.className = 'api-search__fqsen';
                fqsen.textContent = entry[1];
                link.appendChild(name);
                link.appendChild(type);
                link.appendChild(fqsen);
                item.appendChild(link);
                list.appendChild(item);
            });

            if (!results.length && input.value.trim()) {
                var empty = document.createElement('li');
                empty.className = 'api-search__empty';
                empty.textContent = index ? 'Nothing found' : 'Loading …';
                list.appendChild(empty);
            }

            var open = input.value.trim() !== '' && document.activeElement === input;
            list.classList.toggle('show', open);
            input.setAttribute('aria-expanded', open ? 'true' : 'false');
            input.removeAttribute('aria-activedescendant');
            announce(!open || !index ? '' : (results.length ? results.length + (results.length === 1 ? ' result' : ' results') : 'Nothing found'));
        }

        // Screen readers announce the number of results once the typing pauses
        var status = document.getElementById('api-search-status');
        var announceTimer;

        function announce(text) {
            window.clearTimeout(announceTimer);

            if (status) {
                announceTimer = window.setTimeout(function () {
                    status.textContent = text;
                }, 500);
            }
        }

        function search() {
            var needle = input.value.trim().toLowerCase().replace(/^\\+/, '').replace(/\(\)$/, '');
            var words = needle.split(/[\s\\:]+/).filter(Boolean);

            results = [];

            if (needle && index) {
                results = index
                    .map(function (entry) { return [score(entry, needle, words), entry]; })
                    .filter(function (pair) { return pair[0] >= 0; })
                    .sort(function (a, b) { return a[0] - b[0] || a[1][1].localeCompare(b[1][1]); })
                    .slice(0, SEARCH_LIMIT)
                    .map(function (pair) { return pair[1]; });
            }

            render();
        }

        function setActive(index) {
            var items = list.querySelectorAll('[role="option"]');

            if (!items.length) {
                return;
            }

            active = (index + items.length) % items.length;
            Array.prototype.forEach.call(items, function (item, i) {
                item.classList.toggle('active', i === active);
            });
            input.setAttribute('aria-activedescendant', items[active].id);
            items[active].scrollIntoView({block: 'nearest'});
        }

        input.addEventListener('focus', function () {
            load();
            render();
        });
        input.addEventListener('input', search);
        input.addEventListener('keydown', function (event) {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                setActive(active + (event.key === 'ArrowDown' ? 1 : -1));
            } else if (event.key === 'Enter') {
                event.preventDefault();
                var link = list.querySelectorAll('[role="option"] a')[active < 0 ? 0 : active];

                if (link) {
                    window.location.href = link.href;
                }
            } else if (event.key === 'Escape') {
                input.value = '';
                search();
            }
        });
        input.addEventListener('blur', function () {
            // Give clicks on a result time to follow the link
            window.setTimeout(render, 200);
        });

        // "/" focuses the search, like on GitHub and many documentation sites
        document.addEventListener('keydown', function (event) {
            var target = event.target;

            if (event.key === '/' && !/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) && !target.isContentEditable) {
                event.preventDefault();
                input.focus();
            }
        });
    }

    /*
     * Permalinks: open the member named in the URL fragment (#method_getInstance).
     */
    function showMemberFromHash() {
        var id = decodeURIComponent(window.location.hash.slice(1));
        var member = id && document.getElementById(id);
        var toggle = member && member.classList.contains('element__node') && member.querySelector('.node__toggle');
        var details = toggle && document.getElementById(toggle.getAttribute('aria-controls'));

        if (details) {
            details.classList.add('show');
            toggle.setAttribute('aria-expanded', 'true');
        }
    }

    /*
     * Namespace tree: scroll the current entry into view.
     */
    function initNavigation() {
        var toggle = document.querySelector('.api-nav__toggle');

        // The namespace tree is a collapsible menu on small screens
        if (toggle && !window.matchMedia('(min-width: 992px)').matches) {
            toggle.open = false;
        }

        var tree = document.querySelector('.api-nav');
        var current = tree && tree.querySelector('[aria-current="page"]');

        if (current) {
            tree.scrollTop = current.offsetTop - tree.clientHeight / 3;
        }
    }

    /*
     * Syntax highlighting. phpDocumentor marks code blocks without a language as "prettyprint";
     * Prism only highlights elements with a language-* class, so treat them as PHP.
     */
    function highlightCode() {
        each('pre.prettyprint > code.prettyprint', function (code) {
            code.classList.add('language-php');
        });

        if (window.Prism) {
            window.Prism.highlightAll();
        }
    }

    /*
     * Class hierarchy diagram: pan and zoom the generated SVG with svg-pan-zoom, find elements by name
     * and focus the element named in the URL fragment (graph_class.html#Joomla%5CCMS%5CTable%5CTable).
     */
    function initClassGraph() {
        var graph = document.getElementById('class-graph');

        if (!graph || !window.svgPanZoom) {
            return;
        }

        var FOCUS_ZOOM = 1.5;
        var HIGHLIGHT_COLOR = '#e67e22';
        var form = document.getElementById('class-graph-search');
        var query = document.getElementById('class-graph-query');
        var message = document.getElementById('class-graph-message');
        var panZoom = null;
        var nodes = [];
        var highlighted = null;

        function fitHeight() {
            graph.style.height = Math.max(300, window.innerHeight - 300) + 'px';
        }

        function isLoaded() {
            var svg = graph.contentDocument && graph.contentDocument.documentElement;

            return svg && svg.nodeName.toLowerCase() === 'svg';
        }

        function nameOf(node) {
            return node.id.replace(/^\\/, '');
        }

        function setRealZoom(realZoom) {
            panZoom.zoom(panZoom.getZoom() * realZoom / panZoom.getSizes().realZoom);
        }

        function showActualSize() {
            setRealZoom(1);
            panZoom.pan({x: 0, y: 0});
        }

        function highlight(node) {
            if (highlighted) {
                highlighted.shape.setAttribute('stroke', highlighted.stroke);
                highlighted.shape.setAttribute('stroke-width', highlighted.strokeWidth);
            }

            var shape = node.querySelector('polygon, path, ellipse');

            if (!shape) {
                highlighted = null;

                return;
            }

            highlighted = {
                shape: shape,
                stroke: shape.getAttribute('stroke') || '',
                strokeWidth: shape.getAttribute('stroke-width') || '1'
            };
            shape.setAttribute('stroke', HIGHLIGHT_COLOR);
            shape.setAttribute('stroke-width', '4');
        }

        // Zoom in on a node and move it to the centre of the viewer. The position is computed in the
        // coordinates of svg-pan-zoom's viewport group, so it does not depend on the current pan/zoom,
        // which svg-pan-zoom only applies to the DOM on the next animation frame.
        function focusNode(node) {
            var svg = graph.contentDocument.documentElement;
            var viewport = svg.querySelector('.svg-pan-zoom_viewport');
            var box = node.getBBox();
            var center = svg.createSVGPoint();

            center.x = box.x + box.width / 2;
            center.y = box.y + box.height / 2;
            center = center.matrixTransform(viewport.getCTM().inverse().multiply(node.getCTM()));

            var sizes = panZoom.getSizes();

            setRealZoom(FOCUS_ZOOM);
            panZoom.pan({x: sizes.width / 2 - center.x * FOCUS_ZOOM, y: sizes.height / 2 - center.y * FOCUS_ZOOM});
            highlight(node);
        }

        // Exact FQCN first, then the short name, then any element containing the text
        function findNode(text) {
            var needle = text.trim().replace(/^\\/, '').toLowerCase();

            if (!needle) {
                return null;
            }

            var matchers = [
                function (name) { return name.toLowerCase() === needle; },
                function (name) { return name.toLowerCase().split('\\').pop() === needle; },
                function (name) { return name.toLowerCase().indexOf(needle) !== -1; }
            ];

            for (var i = 0; i < matchers.length; i++) {
                for (var j = 0; j < nodes.length; j++) {
                    if (matchers[i](nameOf(nodes[j]))) {
                        return nodes[j];
                    }
                }
            }

            return null;
        }

        function showElement(text) {
            var node = findNode(text);

            if (message) {
                message.textContent = node ? '' : 'No class, interface, trait or enum matches "' + text + '".';
            }

            if (node) {
                focusNode(node);
            }

            return node;
        }

        function showFromHash() {
            var name;

            try {
                name = decodeURIComponent(window.location.hash.slice(1));
            } catch (e) {
                return false;
            }

            if (!name) {
                return false;
            }

            if (query) {
                query.value = name;
            }

            return !!showElement(name);
        }

        // Dragging the diagram must not open the class a drag happens to start or end on
        function preventClickAfterDrag(svgDocument) {
            var start = null;

            svgDocument.addEventListener('mousedown', function (event) {
                start = {x: event.clientX, y: event.clientY};
            }, true);
            svgDocument.addEventListener('click', function (event) {
                if (start && Math.abs(event.clientX - start.x) + Math.abs(event.clientY - start.y) > 4) {
                    event.preventDefault();
                    event.stopPropagation();
                }
            }, true);
        }

        function start() {
            var svgDocument = graph.contentDocument;

            panZoom = window.svgPanZoom(graph, {
                controlIconsEnabled: false,
                fit: true,
                center: true,
                minZoom: 0.1,
                maxZoom: 100
            });
            nodes = Array.prototype.slice.call(svgDocument.querySelectorAll('g.node[id]'));
            preventClickAfterDrag(svgDocument);

            var list = document.getElementById('class-graph-elements');

            if (list) {
                list.innerHTML = '';
                nodes.map(nameOf).sort().forEach(function (name) {
                    var option = document.createElement('option');

                    option.value = name;
                    list.appendChild(option);
                });
            }

            if (!showFromHash()) {
                showActualSize();
            }

            window.addEventListener('hashchange', showFromHash);
            window.addEventListener('resize', function () {
                fitHeight();
                panZoom.resize();
            });
        }

        if (form) {
            form.addEventListener('submit', function (event) {
                event.preventDefault();

                var node = panZoom && showElement(query.value);

                if (node) {
                    history.replaceState(null, '', '#' + encodeURIComponent(nameOf(node)));
                }
            });
        }

        document.addEventListener('click', function (event) {
            var button = event.target.closest('[data-graph-action]');

            if (!button || !panZoom) {
                return;
            }

            switch (button.getAttribute('data-graph-action')) {
                case 'zoom-in':
                    panZoom.zoomIn();
                    break;
                case 'zoom-out':
                    panZoom.zoomOut();
                    break;
                case 'actual-size':
                    showActualSize();
                    break;
                case 'fit':
                    panZoom.fit();
                    panZoom.center();
                    break;
            }
        });

        fitHeight();

        if (isLoaded()) {
            start();
        } else {
            graph.addEventListener('load', start);
        }
    }

    document.addEventListener('click', function (event) {
        var target = event.target;
        var toggle = target.closest('[data-bs-toggle="dropdown"]');

        if (toggle) {
            event.preventDefault();
            toggleDropdown(toggle);

            return;
        }

        closeDropdowns();

        var filterButton = target.closest('[data-bs-toggle="buttons-checkbox"] .btn');

        if (filterButton) {
            event.preventDefault();
            toggleFilterButton(filterButton);

            return;
        }

        var collapse = target.closest('[data-bs-toggle="collapse"]');
        var card = !collapse && target.closest('.node--clickable');

        // A click anywhere on a member card works like its button; links navigate, and clicks in the
        // opened details or while selecting text don't close it
        if (card) {
            var details = target.closest('.collapse');

            if (target.closest('a, button, summary') || (details && card.contains(details)) || String(window.getSelection()).trim() !== '') {
                return;
            }

            collapse = card.querySelector('.node__toggle');
        }

        if (collapse) {
            event.preventDefault();
            toggleCollapse(collapse);
        }
    });

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') {
            closeDropdowns();
        }
    });

    function init() {
        applyTypeFilter();
        initStickyNavigation();
        initSearch();
        initFrameworkLinks();
        initNavigation();
        showMemberFromHash();
        window.addEventListener('hashchange', showMemberFromHash);
        highlightCode();
        initClassGraph();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
}(window, document));
