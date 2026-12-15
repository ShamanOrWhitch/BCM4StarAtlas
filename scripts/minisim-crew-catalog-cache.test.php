<?php
// Run: php scripts/minisim-crew-catalog-cache.test.php [plugin source]
$path = $argv[1] ?? __DIR__ . '/../mini-sim/bcm-mini-sim.php';
$source = file_get_contents($path);
$start = strpos($source, 'function bcm_mini_sim_crew_catalog()');
if ($start === false || !preg_match('/\n}\r?\n/', $source, $end, PREG_OFFSET_CAPTURE, $start)) {
    throw new RuntimeException('Crew catalog function not found');
}
eval(substr($source, $start, $end[0][1] + strlen($end[0][0]) - $start));
define('MINUTE_IN_SECONDS', 60);
$cache = array(); $remoteCalls = 0; $rows = array();
function get_transient($key) { global $cache; return $cache[$key][0] ?? false; }
function set_transient($key, $value, $ttl) { global $cache; $cache[$key] = array($value, $ttl); }
function bcm_mini_sim_remote_json($url, $method, $body, $timeout) { global $remoteCalls, $rows; ++$remoteCalls; return $rows; }
function check($value, $message) { if (!$value) throw new RuntimeException($message); }
$rows = array(array('mint'=>'crew1','name'=>'Crew One','attributes'=>array('itemType'=>'crew')), array('mint'=>'ship1','attributes'=>array('itemType'=>'ship')));
$first = bcm_mini_sim_crew_catalog();
check(array_keys($first) === array('crew1'), 'only crew should be indexed');
$rows = array();
check(bcm_mini_sim_crew_catalog() === $first, 'second read must return cached crew');
check($remoteCalls === 1, 'warm read must not request Galaxy again');
check(($cache['bcm_mini_sim_crew_catalog_v3'][1] ?? 0) === 1800, '30 minute TTL on the current key');
$cache = array();
check(bcm_mini_sim_crew_catalog() === array(), 'cold empty result');
check($cache === array(), 'empty result must not poison cache');
check($remoteCalls === 2, 'expired/absent cache must refetch');
echo "PASS: crew catalog cache hit, TTL, filtering and empty response\n";
