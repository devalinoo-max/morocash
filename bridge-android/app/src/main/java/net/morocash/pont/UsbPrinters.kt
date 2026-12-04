package net.morocash.pont

import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbEndpoint
import android.hardware.usb.UsbInterface
import android.hardware.usb.UsbManager
import android.os.Build
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Imprimante branchée au téléphone par un câble USB (OTG). */
class UsbPrinters(private val context: Context) : Transport {
    override val prefix = "usb:"

    private val manager get() = context.getSystemService(Context.USB_SERVICE) as? UsbManager

    private fun idOf(d: UsbDevice) = "$prefix${d.vendorId}:${d.productId}"

    fun search(onFound: (Found) -> Unit) {
        manager?.deviceList?.values?.filter { outputOf(it) != null }?.forEach {
            onFound(Found(idOf(it), it.productName?.trim().takeUnless { n -> n.isNullOrEmpty() } ?: "Imprimante USB", "usb"))
        }
    }

    private fun outputOf(d: UsbDevice): Pair<UsbInterface, UsbEndpoint>? {
        for (i in 0 until d.interfaceCount) {
            val face = d.getInterface(i)
            if (face.interfaceClass != UsbConstants.USB_CLASS_PRINTER) continue
            for (e in 0 until face.endpointCount) {
                val end = face.getEndpoint(e)
                if (end.type == UsbConstants.USB_ENDPOINT_XFER_BULK && end.direction == UsbConstants.USB_DIR_OUT) return face to end
            }
        }
        return null
    }

    override fun print(id: String, bytes: ByteArray) {
        val usb = manager ?: throw PrintFailure(Code.UNAVAILABLE)
        val device = usb.deviceList.values.firstOrNull { idOf(it) == id } ?: throw PrintFailure(Code.NOT_FOUND)
        val (face, out) = outputOf(device) ?: throw PrintFailure(Code.NOT_A_PRINTER)
        if (!usb.hasPermission(device) && !askPermission(usb, device)) throw PrintFailure(Code.PERMISSION)
        val link = usb.openDevice(device) ?: throw PrintFailure(Code.DISCONNECTED)
        try {
            if (!link.claimInterface(face, true)) throw PrintFailure(Code.DISCONNECTED)
            var at = 0
            while (at < bytes.size) {
                val n = minOf(CHUNK, bytes.size - at)
                val sent = link.bulkTransfer(out, bytes, at, n, 15_000)
                if (sent <= 0) throw PrintFailure(Code.DISCONNECTED)
                at += sent
            }
            link.releaseInterface(face)
        } finally {
            link.close()
        }
    }

    private fun askPermission(usb: UsbManager, device: UsbDevice): Boolean {
        val answered = CountDownLatch(1)
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context, i: Intent) = answered.countDown()
        }
        val filter = IntentFilter(ACTION)
        if (Build.VERSION.SDK_INT >= 33) context.registerReceiver(receiver, filter, Context.RECEIVER_NOT_EXPORTED)
        else @Suppress("UnspecifiedRegisterReceiverFlag") context.registerReceiver(receiver, filter)
        try {
            // Modifiable : le système y écrit la réponse du commerçant.
            val flags = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0
            val reply = PendingIntent.getBroadcast(context, 0, Intent(ACTION).setPackage(context.packageName), flags)
            usb.requestPermission(device, reply)
            answered.await(60, TimeUnit.SECONDS)
        } finally {
            context.unregisterReceiver(receiver)
        }
        return usb.hasPermission(device)
    }

    private companion object {
        const val CHUNK = 4096
        const val ACTION = "net.morocash.pont.USB"
    }
}
