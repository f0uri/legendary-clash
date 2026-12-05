package ma.legendaryclash.app.data

import okhttp3.Cookie
import okhttp3.CookieJar
import okhttp3.FormBody
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.net.CookieManager as JavaCookieManager
import java.net.URI

class ApiException(val statusCode: Int, message: String) : Exception(message)

class ApiClient(baseUrl: String) {
    private val base = baseUrl.trimEnd('/')
    private val cookieManager = JavaCookieManager().apply { setPolicy(java.net.CookiePolicy.ACCEPT_ALL) }
    private val client = OkHttpClient.Builder()
        .cookieJar(object : CookieJar {
            override fun saveFromResponse(url: okhttp3.HttpUrl, cookies: List<Cookie>) {
                cookies.forEach { cookie -> cookieManager.cookieStore.add(URI.create(url.toString()), cookie) }
            }
            override fun loadForRequest(url: okhttp3.HttpUrl): List<Cookie> =
                cookieManager.cookieStore.get(URI.create(url.toString())).orEmpty()
        })
        .build()

    private fun csrf(): String = cookieManager.cookieStore.cookies.firstOrNull { it.name == "lc_csrf" }?.value.orEmpty()

    fun request(path: String, method: String = "GET", body: JSONObject? = null): JSONObject? {
        val builder = Request.Builder().url("$base/api/v1$path")
        if (method != "GET") builder.header("X-CSRF-Token", csrf())
        val requestBody = body?.toString()?.toRequestBody("application/json; charset=utf-8".toMediaType())
        builder.method(method, requestBody ?: if (method == "POST") FormBody.Builder().build() else null)
        client.newCall(builder.build()).execute().use { response ->
            val text = response.body?.string().orEmpty()
            val json = text.takeIf { it.isNotBlank() }?.let { JSONObject(it) }
            if (!response.isSuccessful) {
                val message = json?.optJSONObject("error")?.optString("messageAr") ?: "تعذر تنفيذ الطلب."
                throw ApiException(response.code, message)
            }
            return json
        }
    }

    fun login(email: String, password: String): Player {
        val response = request("/auth/login", "POST", JSONObject().put("email", email).put("password", password))!!
        return Player.fromJson(response.getJSONObject("user"))
    }

    fun register(email: String, password: String, displayNameAr: String): Player {
        val response = request("/auth/register", "POST", JSONObject().put("email", email).put("password", password).put("displayNameAr", displayNameAr))!!
        return Player.fromJson(response.getJSONObject("user"))
    }

    fun me(): Player = Player.fromJson(request("/auth/me")!!.getJSONObject("user"))

    fun logout() { request("/auth/logout", "POST", JSONObject()) }

    fun collection(): List<CollectionEntry> {
        val array = request("/collection")!!.getJSONArray("cards")
        return (0 until array.length()).map { array.getJSONObject(it) }.map {
            CollectionEntry(Card.fromJson(it.getJSONObject("card")), it.getInt("quantity"), it.getInt("level"))
        }
    }

    fun decks(): List<Deck> {
        val array = request("/decks")!!.getJSONArray("decks")
        return (0 until array.length()).map { array.getJSONObject(it) }.map { deck ->
            val cards = deck.getJSONArray("cards")
            Deck(
                deck.getString("id"), deck.getString("nameAr"), deck.getInt("is_active") == 1,
                (0 until cards.length()).map { cards.getJSONObject(it) }.map {
                    DeckCard(it.getString("cardId"), it.getBoolean("isMonster"), Card.fromJson(it.getJSONObject("card")))
                },
            )
        }
    }

    fun startPve(deckId: String, difficulty: String): BattleState =
        BattleState.fromJson(request("/battles/pve", "POST", JSONObject().put("deckId", deckId).put("difficulty", difficulty))!!.getJSONObject("battle"))

    fun battleAction(battleId: String, action: JSONObject): BattleState =
        BattleState.fromJson(request("/battles/$battleId/actions", "POST", JSONObject().put("action", action))!!.getJSONObject("battle"))

    fun imageUrl(card: Card): String? = card.imageKey?.let { "$base/api/v1/images/$it" }
}
