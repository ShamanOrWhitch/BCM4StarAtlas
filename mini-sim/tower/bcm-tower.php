<?php
/**
 * BCM Tower mode — lightweight WebGL tower descent for BCM Mini Space Simulation.
 *
 * Shortcode: [bcm_tower]
 *
 * This module is intentionally separate from the existing 6DOF mini-sim so the
 * prototype can be tested without changing the current labyrinth controls.
 */

if (!defined('ABSPATH')) {
    exit;
}

// Tower keeps a separate release number; this is its sole semantic version source.
define('BCM_TOWER_VERSION', '0.3.14');
define('BCM_TOWER_PATH', __DIR__ . '/');
define('BCM_TOWER_URL', trailingslashit(plugin_dir_url(__FILE__)));

/**
 * Cache version of a Mini-Sim file (owner 23.11.2026: the island did not change on the site).
 * The First Planet bundle used to carry only BCM_TOWER_VERSION, unchanged since 0.15.36, so
 * browsers and WordPress caches kept the old bundle after every rebuild. The version now also
 * follows the Mini-Sim release and a digest of the actual file content.
 */
function bcm_tower_file_version($relative) {
    $base = defined('BCM_MINI_SIM_PATH') ? BCM_MINI_SIM_PATH : dirname(BCM_TOWER_PATH) . '/';
    $path = $base . ltrim($relative, '/');
    static $versions = array();
    if (isset($versions[$path])) return $versions[$path];
    $version = BCM_TOWER_VERSION . (defined('BCM_MINI_SIM_VERSION') ? '-' . BCM_MINI_SIM_VERSION : '');
    // Content, not timestamp: reproducible ZIPs and same-size edits can share an mtime.
    // Cache once per PHP request; only the explicitly enqueued source files are hashed.
    if (is_file($path) && is_readable($path)) {
        $digest = hash_file('sha256', $path);
        if ($digest !== false) $version .= '-' . substr($digest, 0, 16);
    }
    return $versions[$path] = $version;
}

function bcm_tower_pick_asset($assets, $names, $type = 'image') {
    $wanted = array_map('strtolower', (array) $names);

    foreach ($wanted as $wanted_name) {
        foreach ((array) $assets as $asset) {
            if (($asset['type'] ?? '') === $type && strtolower($asset['name'] ?? '') === $wanted_name) {
                return $asset['url'];
            }
        }
    }

    foreach ((array) $assets as $asset) {
        if (($asset['type'] ?? '') !== $type) {
            continue;
        }

        $basename = strtolower(pathinfo($asset['name'] ?? '', PATHINFO_FILENAME));
        foreach ($wanted as $wanted_name) {
            if ($basename === strtolower(pathinfo($wanted_name, PATHINFO_FILENAME))) {
                return $asset['url'];
            }
        }
    }

    return '';
}

function bcm_tower_asset_urls($assets, $pattern, $type = 'image') {
    $urls = array();
    foreach ((array) $assets as $asset) {
        if (($asset['type'] ?? '') !== $type) continue;
        $name = $asset['name'] ?? '';
        if ($name !== '' && preg_match($pattern, $name)) $urls[] = $asset['url'];
    }
    return array_values(array_unique($urls));
}

function bcm_tower_scan_local_assets() {
    // Only cache this request, never persist a stale deployment inventory.
    static $cached = null;
    if ($cached !== null) return $cached;
    $complete = true;
    $assets = array();
    $base_path = BCM_TOWER_PATH . 'assets/';
    $allowed = array('png', 'jpg', 'jpeg', 'webp', 'gif', 'mp4', 'webm', 'ogg', 'mp3', 'm4a', 'wav');

    if (!is_dir($base_path)) {
        return $assets;
    }

    try {
        $iterator = new RecursiveIteratorIterator(
            new RecursiveDirectoryIterator($base_path, FilesystemIterator::SKIP_DOTS)
        );
        foreach ($iterator as $file) {
            if (!$file->isFile()) continue;

            $relative = ltrim(str_replace($base_path, '', $file->getPathname()), '/\\');
            $extension = strtolower(pathinfo($relative, PATHINFO_EXTENSION));
            if (!in_array($extension, $allowed, true)) continue;

            if (in_array($extension, array('mp4', 'webm'), true)) {
                $type = 'video';
            } elseif (in_array($extension, array('mp3', 'm4a', 'wav', 'ogg'), true)) {
                $type = 'audio';
            } else {
                $type = 'image';
            }

            $assets[] = array(
                'name' => $relative,
                'url' => BCM_TOWER_URL . 'assets/' . str_replace('%2F', '/', rawurlencode(str_replace('\\', '/', $relative))),
                'type' => $type,
                'extension' => $extension,
            );
        }
    } catch (Exception $e) {
        $complete = false;
    }

    usort($assets, function ($a, $b) {
        return strcasecmp($a['name'], $b['name']);
    });

    if ($complete) $cached = $assets;
    return $assets;
}

function bcm_tower_get_assets() {
    $assets = array();

    // Keep the existing mini-sim asset library available.
    if (function_exists('bcm_mini_sim_get_assets')) {
        $assets = bcm_mini_sim_get_assets();
    }

    // Also scan the Tower module's own assets directory.
    $tower_assets = bcm_tower_scan_local_assets();

    return array_merge($assets, $tower_assets);
}

// IDEA-064: existing Mini-Sim/Tower assets and First Planet's own audio.
function bcm_tower_training_tracks($assets) {
    $tracks = array();
    foreach ($assets as $asset) {
        if (empty($asset['url']) || strtolower(pathinfo($asset['name'] ?? '', PATHINFO_EXTENSION)) !== 'mp3') continue;
        $tracks[$asset['url']] = array('name' => pathinfo($asset['name'], PATHINFO_FILENAME), 'url' => $asset['url']);
    }
    foreach (glob(BCM_MINI_SIM_PATH . 'first-planet/audio/*') ?: array() as $file) {
        if (!is_file($file) || strtolower(pathinfo($file, PATHINFO_EXTENSION)) !== 'mp3') continue;
        $url = BCM_MINI_SIM_URL . 'first-planet/audio/' . rawurlencode(basename($file));
        $tracks[$url] = array('name' => pathinfo($file, PATHINFO_FILENAME), 'url' => $url);
    }
    $tracks = array_values($tracks);
    usort($tracks, static function($a, $b) { return strcasecmp($a['name'], $b['name']) ?: strcmp($a['url'], $b['url']); });
    return $tracks;
}

function bcm_tower_get_client_config($assets = null) {
    if ($assets === null) {
        $assets = bcm_tower_get_assets();
    }

    return array(
        'threeUrl' => defined('BCM_MINI_SIM_URL') ? BCM_MINI_SIM_URL . 'assets/js/three.min.js' : '',
        'gltfLoaderUrl' => defined('BCM_MINI_SIM_URL') ? BCM_MINI_SIM_URL . 'assets/js/GLTFLoader.js' : '',
        'towerMeshBase' => BCM_TOWER_URL . 'assets/mesh/',
        // Ring pig sheet for the Tower creatures (tower-creatures.js).
        'ringMobsArt' => defined('BCM_MINI_SIM_URL') ? BCM_MINI_SIM_URL . 'assets/ring-bosses/mobs.webp' : '',
        'ringMobsUrl' => defined('BCM_MINI_SIM_URL') ? BCM_MINI_SIM_URL . 'assets/js/ring-mobs.js' : '',
        'towerCreaturesUrl' => BCM_TOWER_URL . 'assets/js/tower-creatures.js',
        // Resolve the real Tower landing clip from plugin assets first,
        // then from the WordPress Media Library.
        'transition' => bcm_tower_pick_asset($assets, array('tower.mp4'), 'video')
            ?: (function_exists('bcm_mini_sim_find_media_asset')
                ? bcm_mini_sim_find_media_asset('tower.mp4')
                : ''),
        // Do not substitute portal2/portal3/portal1 here. Tower entry has its
        // own landing video contract and must wait for tower.mp4.
        'transitionFallbacks' => array(),
        'towerAudio' => bcm_tower_pick_asset($assets, array('tower.mp3'), 'audio'),
        'planetTransition' => bcm_tower_pick_asset($assets, array('onicss.mp4'), 'video'),
        // Own landing clip per planet; a planet without one keeps onicss.mp4.
        'planetTransitions' => array_filter(array(
            'first' => bcm_tower_pick_asset($assets, array('landing-twinsun.mp4'), 'video'),
            'fable' => bcm_tower_pick_asset($assets, array('landing-fable.mp4'), 'video'),
            'opus' => bcm_tower_pick_asset($assets, array('landing-opus.mp4'), 'video'),
            // Owner 24.11.2026: Pearce stands at MUD CSS; its own landing in Galia at MUD.
            'pearce' => bcm_tower_pick_asset($assets, array('landing-pearce.mp4'), 'video'),
        )),
        // Own departure film (Tower -> space), played forward. A planet without
        // one reverses its landing clip.
        'planetAscents' => array_filter(array(
            'opus' => bcm_tower_pick_asset($assets, array('departure-opus.mp4'), 'video'),
        )),
        'firstPlanetAudio' => bcm_tower_pick_asset($assets, array('FP.mp3'), 'audio') ?: BCM_MINI_SIM_URL . 'first-planet/audio/FP.mp3',
        'desertRaceAudio' => bcm_tower_pick_asset($assets, array('desertrace.mp3'), 'audio') ?: BCM_MINI_SIM_URL . 'first-planet/audio/desertrace.mp3',
        // Planet Tower shells (owner 16.12.2026): rock, ice and metal tiles cut from art/tower-ring-kits.
        'towerShellTextures' => array_filter(array(
            'rockDark' => bcm_tower_pick_asset($assets, array('shell-rock-dark.jpg'), 'image'),
            'rockBeige' => bcm_tower_pick_asset($assets, array('shell-rock-beige.jpg'), 'image'),
            'ice' => bcm_tower_pick_asset($assets, array('shell-ice.jpg'), 'image'),
            'metal' => bcm_tower_pick_asset($assets, array('shell-metal.jpg'), 'image'),
        )),
        'towerWallJpgPool' => bcm_tower_asset_urls($assets, '/^(towerwall|wall)[^\\/]*\\.(jpg|jpeg)$/i'),
        'towerWallPngPool' => bcm_tower_asset_urls($assets, '/^towerwall[^\\/]*\\.png$/i'),
        'platformPool' => bcm_tower_asset_urls($assets, '/^(platform|paltform)(?!lava|ice)[^\\/]*\\.(png|jpg|jpeg|webp)$/i'),
        'platformLavaPool' => bcm_tower_asset_urls($assets, '/^(platformlava|paltformlava)[^\\/]*\\.(png|jpg|jpeg|webp)$/i'),
        'platformIcePool' => bcm_tower_asset_urls($assets, '/^platformice[^\\/]*\\.(png|jpg|jpeg|webp)$/i'),
        'upperPlatformPool' => bcm_tower_asset_urls($assets, '/^upperplatform[^\\/]*\\.(png|jpg|jpeg|webp)$/i'),
        'rockPool' => bcm_tower_asset_urls($assets, '/^rock[^\\/]*\\.(png|jpg|jpeg|webp)$/i'),
        'liftPool' => bcm_tower_asset_urls($assets, '/^lift[^\\/]*\\.(png|jpg|jpeg|webp)$/i'),
        'boxPool' => bcm_tower_asset_urls($assets, '/^box[^\\/]*\\.(png|jpg|jpeg|webp)$/i'),
        'safeBoxPool' => bcm_tower_asset_urls($assets, '/^safebox[^\\/]*\\.(png|jpg|jpeg|webp)$/i'),
        'dangerBoxPool' => bcm_tower_asset_urls($assets, '/^dangerbox[^\\/]*\\.(png|jpg|jpeg|webp)$/i'),
        'firePool' => bcm_tower_asset_urls($assets, '/^fire(?!metalbear)[^\\/]*\\.(png|jpg|jpeg|webp)$/i'),
        'lavaPool' => bcm_tower_asset_urls($assets, '/^lava[^\\/]*\\.(png|jpg|jpeg|webp)$/i'),
        'landingPool' => bcm_tower_asset_urls($assets, '/^h\\d*\\.(png|jpg|jpeg|webp)$/i'),
        'doorPool' => bcm_tower_asset_urls($assets, '/^door[^\\/]*\\.(png|jpg|jpeg|webp)$/i'),
        'wallDoorPool' => bcm_tower_asset_urls($assets, '/^walldoor\\.(png|jpg|jpeg|webp)$/i'),
        'npcPool' => bcm_tower_asset_urls($assets, '/^(walldoorpiratebear|walldoormetalbear|firemetalbear)[^\\/]*\\.(png|jpg|jpeg|webp)$/i'),
        // Diagnostic Tower background: prefer a future backgroundmenu asset,
        // then use the existing menu background from the mini-sim library.
        'backgroundMenu' => bcm_tower_pick_asset($assets, array(
            'backgroundmenu.png',
            'backgroundmenu.jpg',
            'backgroundmenu.webp',
            'perference bg.png'
        ), 'image'),
        // Owner 19.11.2026: "background в Tower — основа ощущения планеты".
        // Each planet's Tower has its own backdrop; a missing one keeps backgroundMenu.
        'towerBackgrounds' => array_filter(array(
            // Owner 07.12.2026: "у ONI CSS должен быть другой задник, этот задник под посадочный ролик Fable".
            // The green aurora goes back to Fable; ONI CSS (Akenat, the violet evening) takes the violet tree portal
            // from the owner's art; Pearce and Ioki get the steppe pictures (art/planets disign).
            'akenat' => bcm_tower_pick_asset($assets, array('tower-bg-akenat.jpg', 'tower-bg-akenat.webp', 'tower-bg-akenat.png'), 'image'),
            'fable' => bcm_tower_pick_asset($assets, array('tower-bg-fable.jpg', 'tower-bg-fable.webp', 'tower-bg-fable.png'), 'image'),
            'pearce' => bcm_tower_pick_asset($assets, array('tower-bg-pearce.jpg', 'tower-bg-pearce.webp', 'tower-bg-pearce.png'), 'image'),
            'ioki' => bcm_tower_pick_asset($assets, array('tower-bg-ioki.jpg', 'tower-bg-ioki.webp', 'tower-bg-ioki.png'), 'image'),
            'opus' => bcm_tower_pick_asset($assets, array('tower-bg-opus.jpg', 'tower-bg-opus.webp', 'tower-bg-opus.png'), 'image'),
            'first' => bcm_tower_pick_asset($assets, array('tower-bg-twinsun.jpg', 'tower-bg-twinsun.webp', 'tower-bg-twinsun.png'), 'image'),
        )),
        'shipTexture' => bcm_tower_pick_asset($assets, array('ship.png', 'ship.webp', 'ship.jpg', 'ship.jpeg'), 'image'),
        'planetMaps' => array_values(array_map(
            static function ($asset) { return $asset['url']; },
            array_filter($assets, static function ($asset) {
                if (($asset['type'] ?? '') !== 'image') return false;
                $name = strtolower($asset['name'] ?? '');
                return (bool) preg_match('/(^|\\/)planet[^\/]*\\.(png|webp|jpg|jpeg)$/i', $name);
            })
        )),
        'version' => BCM_TOWER_VERSION,
    );
}
function bcm_tower_enqueue_assets() {
    $assets = bcm_tower_get_assets();
    $tower_assets = bcm_tower_scan_local_assets();

    wp_enqueue_style(
        'bcm-tower',
        BCM_TOWER_URL . 'assets/css/tower.css',
        array(),
        bcm_tower_file_version('tower/assets/css/tower.css')
    );

    wp_enqueue_script(
        'bcm-crew-rig',
        plugins_url('assets/js/crew-rig.js', dirname(__DIR__) . '/bcm-mini-sim.php'),
        array(),
        bcm_tower_file_version('assets/js/crew-rig.js'),
        false
    );

    wp_enqueue_script(
        'bcm-crew-core',
        plugins_url('assets/js/crew-core.js', dirname(__DIR__) . '/bcm-mini-sim.php'),
        array('bcm-crew-rig'),
        bcm_tower_file_version('assets/js/crew-core.js') . '-crew-core-player-3',
        false
    );

    // Which planet a name stands for: data only, shared with the Mini-Sim page (planet-ids.js, D-185).
    wp_enqueue_script(
        'bcm-planet-ids',
        plugins_url('assets/js/planet-ids.js', dirname(__DIR__) . '/bcm-mini-sim.php'),
        array(),
        bcm_tower_file_version('assets/js/planet-ids.js'),
        false
    );

    wp_enqueue_script(
        'bcm-planet-landing',
        plugins_url('assets/js/planet-landing.js', dirname(__DIR__) . '/bcm-mini-sim.php'),
        array('bcm-planet-ids'),
        bcm_tower_file_version('assets/js/planet-landing.js'),
        false
    );

    wp_enqueue_script(
        'bcm-input-device',
        plugins_url('assets/js/input-device.js', dirname(__DIR__) . '/bcm-mini-sim.php'),
        array(),
        bcm_tower_file_version('assets/js/input-device.js'),
        false
    );
    // Ring pig mobs walk Tower platforms too (owner 16.12.2026); same handle as the Mini-Sim page.
    wp_enqueue_script(
        'bcm-ring-mobs',
        plugins_url('assets/js/ring-mobs.js', dirname(__DIR__) . '/bcm-mini-sim.php'),
        array(),
        bcm_tower_file_version('assets/js/ring-mobs.js'),
        false
    );
    wp_enqueue_script(
        'bcm-tower-creatures',
        BCM_TOWER_URL . 'assets/js/tower-creatures.js',
        array('bcm-ring-mobs'),
        bcm_tower_file_version('tower/assets/js/tower-creatures.js'),
        false
    );
    wp_enqueue_script(
        'bcm-tower',
        BCM_TOWER_URL . 'assets/js/tower.js',
        array('bcm-crew-core', 'bcm-planet-landing', 'bcm-input-device', 'bcm-tower-creatures'),
        bcm_tower_file_version('tower/assets/js/tower.js'),
        false
    );

    wp_localize_script('bcm-tower', 'BCMTowerConfig', bcm_tower_get_client_config($assets));
    wp_enqueue_script(
        'bcm-first-planet-loader',
        BCM_MINI_SIM_URL . 'first-planet/loader.js',
        array('bcm-tower'),
        bcm_tower_file_version('first-planet/loader.js'),
        false
    );
    wp_localize_script('bcm-first-planet-loader', 'BCMFirstPlanetConfig', array(
        'bundleUrl' => BCM_MINI_SIM_URL . 'first-planet/wp-dist/first-planet.js?ver=' . rawurlencode(bcm_tower_file_version('first-planet/wp-dist/first-planet.js')),
        'styleUrl' => BCM_MINI_SIM_URL . 'first-planet/wp-dist/first-planet.css?ver=' . rawurlencode(bcm_tower_file_version('first-planet/wp-dist/first-planet.css')),
        'meshBase' => BCM_MINI_SIM_URL . 'first-planet/mesh/',
        'meshLibraryBase' => BCM_MINI_SIM_URL . 'first-planet/mesh/library/',
        'propBase' => BCM_MINI_SIM_URL . 'assets/mesh/',
        'trainingTracks' => bcm_tower_training_tracks($assets),
        'audioUrl' => bcm_tower_pick_asset($assets, array('FP.mp3'), 'audio') ?: BCM_MINI_SIM_URL . 'first-planet/audio/FP.mp3',
        'raceAudioUrl' => bcm_tower_pick_asset($assets, array('desertrace.mp3'), 'audio') ?: BCM_MINI_SIM_URL . 'first-planet/audio/desertrace.mp3',
        // SupaFlex, the tower hack on Orbis (owner 03.12.2026: "я добавил музыку для SupaFlex" — "Yes, connect it").
        'supaflexAudioUrl' => bcm_tower_pick_asset($assets, array('supaflex.mp3'), 'audio') ?: BCM_MINI_SIM_URL . 'assets/supaflex.mp3',
    ));
}

function bcm_tower_shortcode($atts = array()) {
    bcm_tower_enqueue_assets();

    $atts = shortcode_atts(array(
        'height' => 'min(100vh, 900px)',
        'crew_image' => '',
        'crew_name' => '',
        'autostart' => '1',
        'embedded' => '0',
    ), $atts, 'bcm_tower');

    $crew_image = trim((string) $atts['crew_image']);
    $crew_name = trim((string) $atts['crew_name']);

    ob_start();
    ?>
    <div class="bcm-tower<?php echo $atts['embedded'] === '1' ? ' bcm-tower-embedded' : ''; ?>"
         data-bcm-tower-autostart="<?php echo $atts['autostart'] === '0' ? '0' : '1'; ?>"
         <?php echo $atts['embedded'] === '1' ? 'hidden' : ''; ?>
         style="--bcm-tower-height:<?php echo esc_attr($atts['height']); ?>;">
        <canvas class="bcm-tower-canvas" tabindex="0"></canvas>

        <div class="bcm-tower-menu">
            <div class="bcm-tower-menu-title">BCM TOWER</div>
            <div class="bcm-tower-menu-subtitle">LOCAL DESCENT</div>
            <div class="bcm-tower-mode-buttons">
                <button type="button" data-tower-mode="single">SINGLE</button>
                <button type="button" data-tower-mode="multi">MULTI</button>
            </div>
            <div class="bcm-tower-menu-help">
                <strong>Управление</strong>
                <div class="bcm-tower-menu-help-keyboard">Клавиатура/мышь: A/D — поворот · Space — джетпак · W/S — высота · мышь — обзор.</div>
                <div class="bcm-tower-menu-help-touch">Телефон: ◄ ► или наклон — поворот башни · ПРЫЖОК — джетпак. В MULTI второй игрок: ◄ / ► + JET.</div>
                <div class="bcm-tower-menu-help-gamepad">Геймпад: левый стик — поворот/высота · A — прыжок · X — действие · Y — новый спуск. В MULTI: один геймпад — P2, два — P1/P2.</div>
                <div class="bcm-tower-menu-warning">Осторожно: падение на 5 пролётов — возврат в начало.</div>
            </div>
        </div>

        <div class="bcm-tower-hud">
            <div class="bcm-tower-title">BCM TOWER — v<?php echo esc_html(BCM_TOWER_VERSION); ?></div>
            <div class="bcm-tower-status">ENGINE LOADING...</div>
            <div class="bcm-tower-level"></div>
            <div class="bcm-tower-mode"></div>
            <div class="bcm-tower-help bcm-tower-help-single">
                <strong>Управление</strong> · A/D — поворот · Space — джетпак · W/S — высота · мышь — обзор · R — новый спуск
            </div>
            <div class="bcm-tower-help bcm-tower-help-touch">
                <strong>Управление</strong> · ◄ ► или наклон — поворот · ПРЫЖОК — джетпак
            </div>
            <div class="bcm-tower-help bcm-tower-help-gamepad"></div>
            <div class="bcm-tower-help bcm-tower-help-multi">
                <strong>Управление</strong> · P1: A/D + W/S + Space + E · P2: ←/→ + ↑/↓ + Right Ctrl + Right Shift
            </div>
            <div class="bcm-tower-warning">Осторожно: падение на 5 пролётов — возврат в начало.</div>
            <div class="bcm-tower-crew" aria-live="polite"></div>
        </div>

        <div class="bcm-tower-split-divider" hidden></div>
        <div class="bcm-tower-split-label bcm-tower-split-p1" hidden>P1</div>
        <div class="bcm-tower-split-label bcm-tower-split-p2" hidden>P2</div>

        <div class="bcm-tower-mobile" aria-hidden="true">
            <div class="bcm-tower-mobile-player bcm-tower-mobile-p1">
                <button data-tower-player="0" data-tower-control="left" type="button" aria-label="Повернуть налево">◄</button>
                <button data-tower-player="0" data-tower-control="right" type="button" aria-label="Повернуть направо">►</button>
                <button data-tower-player="0" data-tower-control="jump" type="button">ПРЫЖОК</button>
            </div>
            <div class="bcm-tower-mobile-player bcm-tower-mobile-p2" hidden>
                <button data-tower-player="1" data-tower-control="left" type="button">◄</button>
                <button data-tower-player="1" data-tower-control="jump" type="button">JET</button>
                <button data-tower-player="1" data-tower-control="right" type="button">►</button>
            </div>
        </div>

        <div class="bcm-tower-transition" hidden>
            <video class="bcm-tower-transition-video" playsinline preload="auto"></video>
            <div class="bcm-tower-transition-label">TOWER LANDING</div>
            <button class="bcm-tower-transition-close" type="button" aria-label="Закрыть">×</button>
        </div>

        <button class="bcm-tower-restart" type="button" hidden>НОВЫЙ СПУСК</button>

        <script type="application/json" class="bcm-tower-inline-config"><?php
            echo wp_json_encode(array(
                'crewImage' => esc_url_raw($crew_image),
                'crewName' => sanitize_text_field($crew_name),
            ));
        ?></script>
    </div>
    <div class="bcm-first-planet-host" hidden>
        <div class="bcm-first-planet-root"></div>
        <div class="bcm-first-planet-load-status" role="status" aria-live="polite">
            Подготовка First Planet…
        </div>
    </div>
    <?php
    return ob_get_clean();
}

add_shortcode('bcm_tower', 'bcm_tower_shortcode');

/**
 * Optional in-browser texture-sheet analyzer.
 *
 * Shortcode: [bcm_tower_texture_slicer]
 *
 * It does not upload or alter source files. The user selects local images and
 * the browser finds candidate texture regions, then exports cropped PNGs.
 */
function bcm_tower_texture_slicer_shortcode() {
    wp_enqueue_style(
        'bcm-tower-texture-slicer',
        BCM_TOWER_URL . 'assets/css/texture-slicer.css',
        array(),
        bcm_tower_file_version('tower/assets/css/texture-slicer.css')
    );
    wp_enqueue_script(
        'bcm-tower-texture-slicer',
        BCM_TOWER_URL . 'assets/js/texture-slicer.js',
        array(),
        bcm_tower_file_version('tower/assets/js/texture-slicer.js'),
        true
    );

    ob_start();
    ?>
    <div class="bcm-tower-slicer">
        <div class="bcm-tower-slicer-head">
            <strong>BCM Texture Sheet Analyzer</strong>
            <span>PNG/JPG/WebP · обработка в браузере</span>
        </div>

        <div class="bcm-tower-slicer-controls">
            <label>Листы
                <input class="bcm-tower-slicer-files" type="file" accept="image/png,image/jpeg,image/webp" multiple>
            </label>
            <label>Режим
                <select class="bcm-tower-slicer-mode">
                    <option value="auto">Auto</option>
                    <option value="alpha">Прозрачность</option>
                    <option value="grid">Сетка</option>
                </select>
            </label>
            <label class="bcm-tower-slicer-grid-row-wrap">Ряды
                <input class="bcm-tower-slicer-rows" type="number" min="1" max="32" value="4">
            </label>
            <label class="bcm-tower-slicer-grid-col-wrap">Колонки
                <input class="bcm-tower-slicer-cols" type="number" min="1" max="32" value="4">
            </label>
            <label>Мин. площадь
                <input class="bcm-tower-slicer-min-area" type="number" min="8" value="160">
            </label>
            <label>Padding
                <input class="bcm-tower-slicer-padding" type="number" min="0" max="32" value="2">
            </label>
            <button class="bcm-tower-slicer-run" type="button">АНАЛИЗИРОВАТЬ</button>
            <button class="bcm-tower-slicer-export-all" type="button" disabled>СКАЧАТЬ PNG</button>
        </div>

        <div class="bcm-tower-slicer-note">
            Auto ищет самостоятельные области по прозрачности/фону. Если лист собран
            строго сеткой, выбери «Сетка» и укажи ряды/колонки.
        </div>

        <div class="bcm-tower-slicer-status">Файлы ещё не выбраны.</div>
        <div class="bcm-tower-slicer-results"></div>
    </div>
    <?php
    return ob_get_clean();
}

add_shortcode('bcm_tower_texture_slicer', 'bcm_tower_texture_slicer_shortcode');
