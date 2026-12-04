package net.morocash.pont

import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.Socket
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

/** Imprimante Wi-Fi ou par câble réseau : ESC/POS brut sur le port 9100. */
class NetworkPrinters(private val port: Int = 9100) : Transport {
    override val prefix = "net:"

    override fun print(id: String, bytes: ByteArray) {
        val host = id.removePrefix(prefix)
        if (!isPrivate(host)) throw PrintFailure(Code.NOT_FOUND)
        val socket = Socket()
        try {
            socket.connect(InetSocketAddress(host, port), 5000)
        } catch (e: Exception) {
            socket.closeQuietly()
            throw PrintFailure(Code.NOT_FOUND, e)
        }
        val guard = Watchdog(30_000) { socket.closeQuietly() }
        try {
            socket.tcpNoDelay = true
            socket.getOutputStream().apply { write(bytes); flush() }
            // Fin d'envoi propre : certaines jettent le ticket si la connexion est coupée net.
            socket.shutdownOutput()
            socket.soTimeout = 3000
            try {
                val input = socket.getInputStream()
                val end = System.currentTimeMillis() + 3000
                while (System.currentTimeMillis() < end && input.read() != -1) Unit
            } catch (e: java.net.SocketTimeoutException) {
                // Elle garde la ligne ouverte : tout est déjà parti.
            }
        } catch (e: Exception) {
            throw PrintFailure(Code.DISCONNECTED, e)
        } finally {
            guard.cancel()
            socket.closeQuietly()
        }
    }

    /** Toutes les adresses du réseau local qui répondent sur le port d'impression. */
    fun search(subnets: List<String> = localSubnets(), onFound: (Found) -> Unit) {
        val pool = Executors.newFixedThreadPool(48)
        for (base in subnets) for (n in 1..254) pool.execute {
            val host = "$base.$n"
            try {
                Socket().use { it.connect(InetSocketAddress(host, port), 600) }
                onFound(Found(prefix + host, "Imprimante réseau $host", "network"))
            } catch (e: Exception) {
                // Personne à cette adresse.
            }
        }
        pool.shutdown()
        pool.awaitTermination(12, TimeUnit.SECONDS)
        pool.shutdownNow()
    }

    companion object {
        private val IPV4 = Regex("""\d{1,3}(\.\d{1,3}){3}""")

        /** Jamais d'envoi vers Internet : un reçu ne sort pas de la boutique. */
        fun isPrivate(host: String): Boolean {
            if (!IPV4.matches(host) || host.split('.').any { it.toInt() > 255 }) return false
            return InetAddress.getByName(host).run { isSiteLocalAddress || isLoopbackAddress }
        }

        fun localSubnets(): List<String> = try {
            NetworkInterface.getNetworkInterfaces().toList()
                .filter { it.isUp && !it.isLoopback && !it.isPointToPoint && !it.name.startsWith("rmnet") && !it.name.startsWith("ccmni") }
                .flatMap { it.inetAddresses.toList() }
                .filter { it is Inet4Address && it.isSiteLocalAddress }
                .map { it.hostAddress!!.substringBeforeLast('.') }
                .distinct().take(2)
        } catch (e: Exception) {
            emptyList()
        }
    }
}

fun java.io.Closeable.closeQuietly() = try {
    close()
} catch (e: Exception) {
    Unit
}

/** Coupe une imprimante muette : elle ne doit pas bloquer la caisse. */
class Watchdog(ms: Long, onTimeout: () -> Unit) {
    private val timer = java.util.Timer(true).apply {
        schedule(object : java.util.TimerTask() {
            override fun run() = onTimeout()
        }, ms)
    }

    fun cancel() = timer.cancel()
}
