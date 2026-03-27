// PrivateFire – System Routes
// Systemstatus, Health-Check, Docker-Info.

const { Router } = require('express');
const si = require('systeminformation');
const { authenticate, requireAdmin } = require('../middleware/auth');
const wsService = require('../services/websocket');
const db = require('../services/database');

const router = Router();

// GET /api/system/health – öffentlicher Health-Check
router.get('/health', async (req, res) => {
  try {
    await db.query('SELECT 1');
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    });
  } catch (err) {
    res.status(503).json({
      status: 'error',
      message: 'Datenbank nicht erreichbar.',
    });
  }
});

// GET /api/system/status – vollständiger Systemstatus (nur Admin)
router.get('/status', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const [cpu, mem, disk, osInfo, time, networkStats] = await Promise.all([
      si.currentLoad(),
      si.mem(),
      si.fsSize(),
      si.osInfo(),
      si.time(),
      si.networkStats(),
    ]);

    const wsStats = wsService.getStats();

    // App- und User-Anzahl
    const appCount = await db.query('SELECT COUNT(*) as count FROM apps');
    const userCount = await db.query('SELECT COUNT(*) as count FROM users');

    res.json({
      system: {
        platform: osInfo.platform,
        distro: osInfo.distro,
        hostname: osInfo.hostname,
        arch: osInfo.arch,
        uptime: time.uptime,
      },
      cpu: {
        usage: cpu.currentLoad?.toFixed(1),
        cores: cpu.cpus?.length || 0,
      },
      memory: {
        total: mem.total,
        used: mem.used,
        free: mem.free,
        usagePercent: ((mem.used / mem.total) * 100).toFixed(1),
      },
      disk: disk.map((d) => ({
        mount: d.mount,
        type: d.type,
        size: d.size,
        used: d.used,
        available: d.available,
        usagePercent: d.use?.toFixed(1),
      })),
      network: networkStats.map((n) => ({
        interface: n.iface,
        rxBytes: n.rx_bytes,
        txBytes: n.tx_bytes,
      })),
      websocket: wsStats,
      counts: {
        apps: parseInt(appCount.rows[0].count, 10),
        users: parseInt(userCount.rows[0].count, 10),
      },
      process: {
        uptime: process.uptime(),
        memoryUsage: process.memoryUsage(),
        nodeVersion: process.version,
      },
    });
  } catch (err) {
    next(err);
  }
});

// GET /api/system/storage – USB-Storage-Info
router.get('/storage', authenticate, requireAdmin, async (req, res, next) => {
  try {
    const disks = await si.fsSize();
    const blockDevices = await si.blockDevices();

    const usbDevices = blockDevices.filter(
      (d) => d.removable || d.type === 'part'
    );

    res.json({
      disks: disks.map((d) => ({
        mount: d.mount,
        type: d.type,
        size: d.size,
        used: d.used,
        available: d.available,
        usagePercent: d.use?.toFixed(1),
      })),
      usbDevices,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
