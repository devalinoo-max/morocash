package net.morocash.pont

import java.util.concurrent.Executors

/** Un travail à la fois : deux envois mêlés donneraient un ticket illisible. */
class PrintJobs(private val transports: List<Transport>) {
    class Job(val id: String) {
        @Volatile var state = "running"
        @Volatile var code: Code? = null
    }

    private val worker = Executors.newSingleThreadExecutor()
    private val jobs = LinkedHashMap<String, Job>()
    private var last = 0

    fun knows(printerId: String) = transports.any { printerId.startsWith(it.prefix) && printerId.length > it.prefix.length }

    @Synchronized
    fun submit(printerId: String, bytes: ByteArray): Job {
        val job = Job((++last).toString())
        jobs[job.id] = job
        while (jobs.size > 20) jobs.remove(jobs.keys.first())
        worker.execute {
            try {
                val t = transports.firstOrNull { printerId.startsWith(it.prefix) } ?: throw PrintFailure(Code.UNAVAILABLE)
                t.print(printerId, bytes)
                job.state = "done"
            } catch (e: PrintFailure) {
                job.code = e.code
                job.state = "error"
            } catch (e: Throwable) {
                job.code = Code.DISCONNECTED
                job.state = "error"
            }
        }
        return job
    }

    @Synchronized
    fun all(): List<Job> = jobs.values.toList()
}
