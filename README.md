# Joomla! API Documentation

This repository hosts the source files used to build the [Joomla! API Documentation](https://api.joomla.org) website.

## Static Files

The `/assets` folder contains the static files used for the general website

- `index.html` is the site's homepage
- `results.html` is the search results page; this uses Google's Custom Search platform
- `.htaccess` and `robots.txt` should be self explanatory

## phpDocumentor Template

The `/template` folder is used by [phpDocumentor](https://www.phpdoc.org/) for generating the API documentation.  A general structure can be found in the `template/template.xml` file.

Most of the static media assets in `/assets` (CSS, JavaScript, and images) are also used within the generated documentation via absolute URLs back to `https://api.joomla.org`; some of the images are template assets or used by the homepage. To try changes to these files before they are deployed, build with `--setting="assets=<URL of your local assets folder>"`, e.g. `--setting="assets=http://localhost/api.joomla.org/assets"`.

The pages use the joomla.org site template (`https://cdn.joomla.org/template/css/template_4.0.x.min.css`, based on Bootstrap 5), with the same header and footer as the other joomla.org sites, plus `css/api.css`. The icons of the header and footer come from Font Awesome Free (`css/fontawesome.min.css` and `webfonts/`, the stylesheet the joomla.org sites use). Documentation built with older versions of the template uses `css/overrides.css` with template 3.0.0 instead.

The class pages link to their source file on GitHub. CI passes the address with `--setting="source.url=..."`, where `{path}` is the path of the file in its repository, `{repo}` the repository of a framework package and `{ref}` its checked out tag; the tags of the framework packages come from `repos/framework-refs.txt`, which `robo repos:checkout` writes.

The class hierarchy diagram is not drawn by phpDocumentor: the template writes the class relations as Graphviz source to `classes.dot`, which the CI pipeline renders with `sfdp -Tsvg classes.dot -o classes.svg` (Graphviz is required for this step; locally, run the same command in the build folder).

The current template and the static pages only use `js/api.js` (plain JavaScript), `js/prism.min.js` and, on the class hierarchy diagram, `js/svg-pan-zoom.min.js`. `js/template.js`, jQuery, jquery-migrate, `js/bootstrap.min.js` and the iviewer files are no longer used by the template, but documentation built with older versions of it still loads them from the server, so they have to stay until all of that documentation has been rebuilt.

## Website Structure

The live website currently has the following top level directories.  The generated documentation is not checked into version control.

- `cms-2.5` contains the API documentation for the Joomla! 2.5 branch
- `cms-3` contains the API documentation for the Joomla! 3.x branch
- `framework-1` contains the API documentation for the Joomla! Framework 1.x branch
- `framework-2` contains the API documentation for the Joomla! Framework 2.x branch

The following directories are no longer indexed by search engines but are still present on the server.

- `1.5` contains the API documentation for the Joomla! 1.5 branch
- `11.4` contains the API documentation for the Joomla! Platform 11.4 release
- `12.1` contains the API documentation for the Joomla! Platform 12.1 release

## Deployment
Deployment is done with Drone CI and consists of 2 pipelines.
- The first pipeline is triggered when a PR or commit is pushed to the master branch. This deploys the static files of the site, which means mainly the homepage.
- The second pipeline is triggered when a custom build is triggered from ci.joomla.org. This needs additional parameters and wont work without it!

### CMS API documentation deployment
To generate the CMS API documentation, go to https://ci.joomla.org/joomla/api.joomla.org and click on "New Build" in the top right corner. In the popup, set "Branch" to "master" and type in "JTYPE" for "key" under "Parameters" and "cms" as value for that key. **You have to click "add" to actually add this!** Besides saving the parameter, this also adds another parameter and we have to type in "JVERSION" as key and the tag-name of the release as value. Remember to click "Add" again!

This checks out the tag from joomla/joomla-cms and then builds the documentation with phpDocumentor including the class hierarchy diagram. This is then automatically uploaded to the api.joomla.org server.

### Framework API documentation deployment
To generate the CMS API documentation, go to https://ci.joomla.org/joomla/api.joomla.org and click on "New Build" in the top right corner. In the popup, set "Branch" to "master" and type in "JTYPE" for "key" under "Parameters" and "framework" as value for that key. **You have to click "add" to actually add this!** Besides saving the parameter, this also adds another parameter and we have to type in "JVERSION" as key and the major version of the framework you want to build. Remember to click "Add" again!

This checks out the framework packages of that version with the Robo.li script (`vendor/bin/robo repos:checkout --fw=4`) into one common folder, then runs phpDocumentor on this, including the class hierarchy diagram, and then uploads that to the corresponding folder on api.joomla.org.

Which packages belong to a framework version is defined in `packages.yml`: each package lists the major versions it was released for under `versions`. The script checks out the newest release of that major version of each of these packages. When a package gets a release for a new major version, add the version to its list.
