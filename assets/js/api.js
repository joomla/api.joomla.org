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
     * Dropdowns: <a data-toggle="dropdown"> opens the menu by adding "open" to its parent.
     */
    function closeDropdowns(except) {
        each('.open > [data-toggle="dropdown"]', function (toggle) {
            if (toggle.parentNode !== except) {
                toggle.parentNode.classList.remove('open');
                toggle.setAttribute('aria-expanded', 'false');
            }
        });
    }

    function toggleDropdown(toggle) {
        var parent = toggle.parentNode;
        var open = !parent.classList.contains('open');

        closeDropdowns(parent);
        parent.classList.toggle('open', open);
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    /*
     * Collapse: an element with data-toggle="collapse" toggles "in" on the elements matched by data-target.
     */
    function toggleCollapse(toggle) {
        each(toggle.getAttribute('data-target') || toggle.getAttribute('href'), function (target) {
            target.classList.toggle('in');
        });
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
     * Keep the sub navigation fixed below the main menu once the page is scrolled past it.
     */
    function initAffix() {
        var wrapper = document.querySelector('.subnav-wrapper');
        var subnav = wrapper && wrapper.querySelector('.subnav');

        if (!subnav || document.body.clientWidth <= 480) {
            return;
        }

        var menu = document.getElementById('mega-menu');
        var offset = subnav.getBoundingClientRect().top + window.pageYOffset - (menu ? menu.offsetHeight : 0);

        wrapper.style.height = subnav.offsetHeight + 'px';

        function update() {
            var fixed = window.pageYOffset > offset;

            subnav.classList.toggle('affix', fixed);
            subnav.classList.toggle('affix-top', !fixed);
        }

        window.addEventListener('scroll', update, {passive: true});
        update();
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
     * Class hierarchy diagram: pan and zoom the generated SVG with svg-pan-zoom.
     */
    function initClassGraph() {
        var graph = document.getElementById('class-graph');

        if (!graph || !window.svgPanZoom) {
            return;
        }

        function fitHeight() {
            graph.style.height = Math.max(300, window.innerHeight - 260) + 'px';
        }

        function isLoaded() {
            var svg = graph.contentDocument && graph.contentDocument.documentElement;

            return svg && svg.nodeName.toLowerCase() === 'svg';
        }

        function start() {
            var panZoom = window.svgPanZoom(graph, {
                controlIconsEnabled: true,
                fit: true,
                center: true,
                minZoom: 0.1,
                maxZoom: 50
            });

            window.addEventListener('resize', function () {
                fitHeight();
                panZoom.resize();
                panZoom.fit();
                panZoom.center();
            });
        }

        fitHeight();

        if (isLoaded()) {
            start();
        } else {
            graph.addEventListener('load', start);
        }
    }

    document.addEventListener('click', function (event) {
        var target = event.target;
        var toggle = target.closest('[data-toggle="dropdown"]');

        if (toggle) {
            event.preventDefault();
            toggleDropdown(toggle);

            return;
        }

        closeDropdowns();

        var filterButton = target.closest('[data-toggle="buttons-checkbox"] .btn');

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

        var collapse = target.closest('[data-toggle="collapse"]');

        if (collapse) {
            if (!collapse.getAttribute('data-target')) {
                event.preventDefault();
            }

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
        initAffix();
        highlightCode();
        initClassGraph();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
}(window, document));
