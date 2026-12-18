<?php
/**
 * @package     Joomla.Internal-Documentation
 *
 * @copyright   Copyright (C) 2022 Open Source Matters, Inc. All rights reserved.
 * @license     GNU General Public License version 2 or later; see LICENSE.txt
 */

use Robo\Symfony\ConsoleIO;
use Robo\Tasks;

require_once 'vendor/autoload.php';

/**
 * Modern php task runner for Joomla! Browser Automated Tests execution
 *
 * @package  RoboFile
 *
 * @since    1.0
 */
class RoboFile extends Tasks
{
	protected $config;

	public function buildApidocu(ConsoleIO $io, $opts = ['fw' => '2'])
	{
		$this->reposCheckout($io, $opts);
		$this->generatePhpdocu($io, $opts);
	}

	/**
	 * Checks out the framework packages of a major version (--fw) at their newest release.
	 *
	 * A package belongs to a version when packages.yml lists the version under "versions". Missing
	 * repositories are cloned into repos/<package>. The source folders and the checked out tags are
	 * written to repos/framework-sources.txt (one folder per line) and repos/framework-refs.txt
	 * ("package:tag,..." for the source links of the template).
	 */
	public function reposCheckout(ConsoleIO $io, $opts = ['fw' => '2'])
	{
		$version = (int) $opts['fw'];

		$this->say('Checking out the Joomla Framework ' . $version . '.x packages');

		if (!$this->config)
		{
			$this->config = \Symfony\Component\Yaml\Yaml::parseFile(__DIR__ . '/packages.yml');
		}

		$sources = [];
		$refs    = [];

		foreach ($this->config['packages'] as $name => $package)
		{
			$package = $package ?: [];

			if (!in_array($version, $package['versions'] ?? [], true))
			{
				continue;
			}

			$repo = $package['repo'] ?? $name;
			$dir  = __DIR__ . '/repos/' . $name;

			if (!is_dir($dir))
			{
				$this->say('Cloning ' . $repo);
				exec('git clone --quiet https://github.com/joomla-framework/' . $repo . '.git ' . escapeshellarg($dir), $output, $result);

				if ($result !== 0)
				{
					throw new \RuntimeException('Could not clone ' . $repo);
				}
			}
			else
			{
				exec('git -C ' . escapeshellarg($dir) . ' fetch --quiet --tags origin');
			}

			$tag = $this->newestRelease($dir, $version);

			if ($tag === null)
			{
				throw new \RuntimeException('packages.yml lists version ' . $version . ' for ' . $name . ', but it has no ' . $version . '.x release');
			}

			exec('git -C ' . escapeshellarg($dir) . ' checkout --quiet --force ' . escapeshellarg('tags/' . $tag), $output, $result);

			if ($result !== 0)
			{
				throw new \RuntimeException('Could not check out ' . $tag . ' of ' . $name);
			}

			$this->say($name . ': ' . $tag);

			$sources[] = 'repos/' . $name . '/src';
			$refs[]    = $name . ':' . $tag;
		}

		file_put_contents(__DIR__ . '/repos/framework-sources.txt', implode("\n", $sources));
		file_put_contents(__DIR__ . '/repos/framework-refs.txt', implode(',', $refs));

		$this->say('Repos have been checked out.');
	}

	/**
	 * The newest release (x.y.z tag, no pre-release) of a major version, by tag creation date.
	 */
	private function newestRelease(string $dir, int $version): ?string
	{
		// The format is quoted: sh (in CI) reads unquoted parentheses as shell syntax
		exec('git -C ' . escapeshellarg($dir) . ' for-each-ref --sort=-creatordate ' . escapeshellarg('--format=%(refname:short)') . ' refs/tags', $tags, $result);

		if ($result !== 0)
		{
			throw new \RuntimeException('Could not list the tags of ' . $dir);
		}

		foreach ($tags as $tag)
		{
			if (preg_match('/^v?' . $version . '\.\d+\.\d+$/', $tag))
			{
				return $tag;
			}
		}

		return null;
	}

	public function generatePhpdocu(ConsoleIO $io, $opts = ['fw' => '2'])
	{
		$this->say('Generate API documentation using phpDocumentor for Joomla Framework ' . $opts['fw'] . '.x packages');

		$sources = file(__DIR__ . '/repos/framework-sources.txt', FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
		$command = 'php phpDocumentor.phar';

		foreach ($sources as $source)
		{
			$command .= ' -d ./' . $source;
		}

		$this->_exec($command . ' -t ./build/framework-' . $opts['fw'] . '/ --template ./template/ --title "Joomla! Framework ' . $opts['fw'] . '.x API" -i ./repos/string/src/phputf8 --defaultpackagename "Joomla Framework"'
			. ' --setting="source.url=https://github.com/joomla-framework/{repo}/blob/{ref}/{path}"'
			. ' --setting="source.refs=' . file_get_contents(__DIR__ . '/repos/framework-refs.txt') . '"');
	}
}
