package ma.legendaryclash.app.data

import org.json.JSONArray
import org.json.JSONObject

data class Player(
    val id: String,
    val displayNameAr: String,
    val level: Int,
    val xp: Int,
    val coins: Int,
    val gems: Int,
    val role: String,
    val wins: Int,
    val losses: Int,
    val pvpRating: Int,
) {
    companion object {
        fun fromJson(json: JSONObject) = Player(
            json.getString("id"), json.getString("displayNameAr"), json.getInt("level"), json.getInt("xp"),
            json.getInt("coins"), json.getInt("gems"), json.getString("role"), json.getInt("wins"),
            json.getInt("losses"), json.getInt("pvpRating"),
        )
    }
}

data class Skill(
    val id: String,
    val nameAr: String,
    val descriptionAr: String,
    val energyCost: Int,
    val cooldown: Int,
)

data class Card(
    val id: String,
    val nameAr: String,
    val descriptionAr: String,
    val cardType: String,
    val rarity: String,
    val element: String,
    val hp: Int,
    val atk: Int,
    val def: Int,
    val energyCost: Int,
    val imageKey: String?,
    val skills: List<Skill>,
) {
    val glyph: String get() = when (element) {
        "fire" -> "🔥"; "water" -> "🌊"; "nature" -> "🌿"; "lightning" -> "⚡"; "ice" -> "❄️"
        "dark" -> "🌙"; "light" -> "☀️"; "earth" -> "⛰️"; else -> "🔮"
    }
    companion object {
        fun fromJson(json: JSONObject): Card {
            val skillsJson = json.optJSONArray("skills") ?: JSONArray()
            return Card(
                json.getString("id"), json.getString("nameAr"), json.getString("descriptionAr"),
                json.getString("cardType"), json.getString("rarity"), json.getString("element"),
                json.getInt("hp"), json.getInt("atk"), json.getInt("def"), json.getInt("energyCost"),
                json.optString("imageKey").ifBlank { null },
                (0 until skillsJson.length()).map { skillsJson.getJSONObject(it) }.map {
                    Skill(it.getString("id"), it.getString("nameAr"), it.getString("descriptionAr"), it.getInt("energyCost"), it.getInt("cooldown"))
                },
            )
        }
    }
}

data class CollectionEntry(val card: Card, val quantity: Int, val level: Int)

data class DeckCard(val cardId: String, val isMonster: Boolean, val card: Card)
data class Deck(val id: String, val nameAr: String, val isActive: Boolean, val cards: List<DeckCard>)

data class RuntimeSkill(
    val id: String, val nameAr: String, val energyCost: Int, val cooldownRemaining: Int,
)

data class StatusInstance(val type: String, val power: Int, val duration: Int)

data class BattleUnit(
    val uid: String,
    val nameAr: String,
    val element: String,
    val hp: Int,
    val maxHp: Int,
    val atk: Int,
    val def: Int,
    val skills: List<RuntimeSkill>,
    val statuses: List<StatusInstance>,
) {
    val glyph: String get() = when (element) {
        "fire" -> "🔥"; "water" -> "🌊"; "nature" -> "🌿"; "lightning" -> "⚡"; "ice" -> "❄️"
        "dark" -> "🌙"; "light" -> "☀️"; "earth" -> "⛰️"; else -> "🔮"
    }
}

data class SupportCard(val id: String, val nameAr: String, val element: String, val energyCost: Int)

data class BattlePlayer(
    val id: String,
    val nameAr: String,
    val team: List<BattleUnit>,
    val activeIndex: Int,
    val energy: Int,
    val maxEnergy: Int,
    val hand: List<String>,
    val supportCards: List<SupportCard>,
)

data class BattleLogEntry(val turn: Int, val messageAr: String)

data class BattleState(
    val id: String,
    val status: String,
    val turn: Int,
    val activePlayerId: String,
    val winnerId: String?,
    val players: List<BattlePlayer>,
    val log: List<BattleLogEntry>,
) {
    companion object {
        fun fromJson(json: JSONObject): BattleState {
            val playersJson = json.getJSONArray("players")
            val players = (0 until playersJson.length()).map { playersJson.getJSONObject(it) }.map { player ->
                val teamJson = player.getJSONArray("team")
                val supportJson = player.getJSONArray("supportCards")
                BattlePlayer(
                    player.getString("id"), player.getString("nameAr"),
                    (0 until teamJson.length()).map { teamJson.getJSONObject(it) }.map { unit ->
                        val skillsJson = unit.getJSONArray("skills")
                        val statusesJson = unit.getJSONArray("statuses")
                        BattleUnit(
                            unit.getString("uid"), unit.getString("nameAr"), unit.getString("element"),
                            unit.getInt("hp"), unit.getInt("maxHp"), unit.getInt("atk"), unit.getInt("def"),
                            (0 until skillsJson.length()).map { skillsJson.getJSONObject(it) }.map {
                                RuntimeSkill(it.getString("id"), it.getString("nameAr"), it.getInt("energyCost"), it.getInt("cooldownRemaining"))
                            },
                            (0 until statusesJson.length()).map { statusesJson.getJSONObject(it) }.map {
                                StatusInstance(it.getString("type"), it.getInt("power"), it.getInt("duration"))
                            },
                        )
                    },
                    player.getInt("activeIndex"), player.getInt("energy"), player.getInt("maxEnergy"),
                    player.getJSONArray("hand").let { hand -> (0 until hand.length()).map { hand.getString(it) } },
                    (0 until supportJson.length()).map { supportJson.getJSONObject(it) }.map {
                        SupportCard(it.getString("id"), it.getString("nameAr"), it.getString("element"), it.getInt("energyCost"))
                    },
                )
            }
            val logJson = json.getJSONArray("log")
            return BattleState(
                json.getString("id"), json.getString("status"), json.getInt("turn"), json.getString("activePlayerId"),
                json.optString("winnerId").ifBlank { null }, players,
                (0 until logJson.length()).map { logJson.getJSONObject(it) }.map { BattleLogEntry(it.getInt("turn"), it.getString("messageAr")) },
            )
        }
    }
}
