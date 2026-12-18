/**
 * Behaviour for the Joomla! API documentation and the static pages of api.joomla.org.
 *
 * This replaces template.js, jQuery and Bootstrap's JavaScript for pages built with the current template.
 * template.js and the jQuery/Bootstrap files are kept because documentation built with older templates
 * still loads them from https://api.joomla.org/js/.
 */
(function (window, document) {
    'use strict';

    var VISIBILITIES = ['public', 'protected', 'private'];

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

    function applyVisibilityFilter() {
        var group = document.querySelector('.btn-group.visibility');

        if (!group) {
            return;
        }

        var showInherited = isPressed(group, 'inherited');
        var selector = VISIBILITIES.map(function (name) {
            return '.node--visibility-' + name + ', .side-nav li.' + name;
        }).join(', ') + ', .node--inherited, .side-nav li.inherited';

        each(selector, function (element) {
            var classes = element.classList;
            var visibility = VISIBILITIES.filter(function (name) {
                return classes.contains('node--visibility-' + name) || classes.contains(name);
            })[0];
            var inherited = classes.contains('node--inherited') || classes.contains('inherited');

            setDisplayed(element, (!visibility || isPressed(group, visibility)) && (!inherited || showInherited));
        });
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
        applyVisibilityFilter();
        applyTypeFilter();
    }

    /*
     * Sidebar headers: clicking the text of a header collapses the list below it.
     */
    function initSidebarHeaders() {
        each('ul.side-nav li.nav-header', function (header) {
            Array.prototype.slice.call(header.childNodes).forEach(function (node) {
                if (node.nodeType !== Node.TEXT_NODE || !node.nodeValue.trim()) {
                    return;
                }

                var label = document.createElement('span');
                label.className = 'side-nav-header';
                header.insertBefore(label, node);
                label.appendChild(node);
            });
        });
    }

    function toggleSidebarSection(label) {
        each(':scope > ul', function (list) {
            setDisplayed(list, list.style.display === 'none');
        }, label.parentNode);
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

        var sidebarLabel = target.closest('.side-nav-header');

        if (sidebarLabel) {
            toggleSidebarSection(sidebarLabel);

            return;
        }

        // Links inside a member card navigate; they don't open or close it
        var collapse = !target.closest('a') && target.closest('[data-bs-toggle="collapse"]');

        if (collapse) {
            event.preventDefault();
            toggleCollapse(collapse);
        }

        // Make the whole summary card of a class, interface, trait or enum link to its page
        var card = target.closest('.element--clickable');
        var link = card && !target.closest('a') && card.querySelector('.element__details');

        if (link) {
            window.location.href = link.href;
        }
    });

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape') {
            closeDropdowns();
        }
    });

    function init() {
        initSidebarHeaders();
        applyVisibilityFilter();
        applyTypeFilter();
        initStickyNavigation();
        highlightCode();
        initClassGraph();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
}(window, document));
