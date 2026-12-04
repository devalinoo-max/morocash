package net.morocash.pont

import android.Manifest
import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothClass
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothSocket
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.os.Build
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Bluetooth classique (SPP), y compris les imprimantes intégrées vues comme « InnerPrinter ». */
@SuppressLint("MissingPermission") // Vérifiée par allowed() avant chaque usage.
class BluetoothPrinters(private val context: Context) : Transport {
    override val prefix = "bt:"

    private val adapter: BluetoothAdapter?
        get() = (context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter

    val exists get() = adapter != null
    val enabled get() = allowed() && adapter?.isEnabled == true

    fun allowed(): Boolean = Build.VERSION.SDK_INT < 31 || granted(Manifest.permission.BLUETOOTH_CONNECT)

    private fun canDiscover(): Boolean =
        granted(if (Build.VERSION.SDK_INT >= 31) Manifest.permission.BLUETOOTH_SCAN else Manifest.permission.ACCESS_FINE_LOCATION)

    /** Ce qu'il reste à demander au commerçant pour chercher une imprimante. */
    fun missingPermissions(): List<String> = when {
        !exists -> emptyList()
        Build.VERSION.SDK_INT >= 31 -> listOf(Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_SCAN)
        else -> listOf(Manifest.permission.ACCESS_FINE_LOCATION)
    }.filterNot(::granted)

    private fun granted(p: String) = context.checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED

    /** D'abord les appareils déjà jumelés, puis ceux allumés autour (environ 12 secondes). */
    fun search(onFound: (Found) -> Unit) {
        val bt = adapter ?: return
        if (!enabled) return
        bt.bondedDevices.forEach { d -> describe(d)?.let(onFound) }
        if (!canDiscover()) return

        val done = CountDownLatch(1)
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context, i: Intent) {
                if (i.action == BluetoothAdapter.ACTION_DISCOVERY_FINISHED) return done.countDown()
                @Suppress("DEPRECATION")
                val d: BluetoothDevice = i.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE) ?: return
                describe(d, i.getStringExtra(BluetoothDevice.EXTRA_NAME))?.let(onFound)
            }
        }
        val filter = IntentFilter(BluetoothDevice.ACTION_FOUND).apply {
            addAction(BluetoothDevice.ACTION_NAME_CHANGED)
            addAction(BluetoothAdapter.ACTION_DISCOVERY_FINISHED)
        }
        // Messages du système : le récepteur doit rester « exporté » pour les recevoir partout.
        context.registerReceiver(receiver, filter)
        try {
            if (bt.startDiscovery()) done.await(15, TimeUnit.SECONDS)
            bt.cancelDiscovery()
        } catch (e: SecurityException) {
            // Autorisation retirée en route : les appareils jumelés suffisent.
        } finally {
            context.unregisterReceiver(receiver)
        }
    }

    private fun describe(d: BluetoothDevice, heard: String? = null): Found? {
        if (d.type == BluetoothDevice.DEVICE_TYPE_LE) return null
        val name = (d.name ?: heard)?.trim().orEmpty()
        if (name.isEmpty()) return null
        val major = d.bluetoothClass?.majorDeviceClass ?: BluetoothClass.Device.Major.UNCATEGORIZED
        if (major in NOT_PRINTERS) return null
        val likely = major == BluetoothClass.Device.Major.IMAGING || PRINTER_NAME.containsMatchIn(name)
        return Found(prefix + d.address, name, "bluetooth", likely)
    }

    override fun print(id: String, bytes: ByteArray) {
        val address = id.removePrefix(prefix)
        val bt = adapter ?: throw PrintFailure(Code.UNAVAILABLE)
        if (!allowed()) throw PrintFailure(Code.PERMISSION)
        if (!bt.isEnabled) throw PrintFailure(Code.BLUETOOTH_OFF)
        if (!BluetoothAdapter.checkBluetoothAddress(address)) throw PrintFailure(Code.NOT_FOUND)
        // Une recherche en cours fait échouer la connexion.
        if (canDiscover()) bt.cancelDiscovery()

        val socket = connect(bt.getRemoteDevice(address))
        val guard = Watchdog(45_000) { socket.closeQuietly() }
        try {
            val out = socket.outputStream
            var at = 0
            while (at < bytes.size) {
                val n = minOf(CHUNK, bytes.size - at)
                out.write(bytes, at, n)
                out.flush()
                at += n
                if (at < bytes.size) Thread.sleep(15)
            }
            // Fermer trop tôt coupe la fin du ticket : on laisse le papier sortir.
            Thread.sleep(minOf(600L + bytes.size / 8, 6000L))
        } catch (e: Exception) {
            throw PrintFailure(Code.DISCONNECTED, e)
        } finally {
            guard.cancel()
            socket.closeQuietly()
        }
    }

    private fun connect(device: BluetoothDevice): BluetoothSocket {
        val attempts = listOf<(BluetoothDevice) -> BluetoothSocket>(
            { it.createRfcommSocketToServiceRecord(SPP) },
            { it.createInsecureRfcommSocketToServiceRecord(SPP) },
            // Petites imprimantes sans annuaire de services : canal 1 en direct.
            { it.javaClass.getMethod("createRfcommSocket", Int::class.javaPrimitiveType).invoke(it, 1) as BluetoothSocket },
        )
        var last: Throwable? = null
        val end = System.currentTimeMillis() + 60_000
        for (open in attempts) {
            if (System.currentTimeMillis() > end) break
            var socket: BluetoothSocket? = null
            // Long : le premier essai peut attendre que le commerçant tape le code de jumelage.
            val guard = Watchdog(40_000) { socket?.closeQuietly() }
            try {
                socket = open(device)
                socket.connect()
                return socket
            } catch (e: SecurityException) {
                throw PrintFailure(Code.PERMISSION, e)
            } catch (e: Exception) {
                last = e
                socket?.closeQuietly()
            } finally {
                guard.cancel()
            }
        }
        throw PrintFailure(Code.NOT_FOUND, last)
    }

    private companion object {
        const val CHUNK = 512
        val SPP: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
        val PRINTER_NAME = Regex("print|pos|mtp|rpp|thermal|xp-|58|80|imprim", RegexOption.IGNORE_CASE)
        val NOT_PRINTERS = setOf(
            BluetoothClass.Device.Major.PHONE,
            BluetoothClass.Device.Major.COMPUTER,
            BluetoothClass.Device.Major.AUDIO_VIDEO,
            BluetoothClass.Device.Major.WEARABLE,
            BluetoothClass.Device.Major.HEALTH,
            BluetoothClass.Device.Major.TOY,
            BluetoothClass.Device.Major.PERIPHERAL,
            BluetoothClass.Device.Major.NETWORKING,
        )
    }
}
