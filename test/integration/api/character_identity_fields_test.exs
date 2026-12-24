defmodule WandererAppWeb.CharacterIdentityFieldsTest do
  @moduledoc """
  `/api/characters` (no authentication when enabled), the map audit API and
  character-activity describe a character by identity only. Location, ship and online status stay
  on the map-scoped character endpoints.
  """
  use WandererAppWeb.ApiCase, async: false

  alias WandererApp.Api.Character
  alias WandererAppWeb.Factory

  @identity_keys ~w(alliance_id alliance_ticker corporation_id corporation_ticker eve_id name)
  @location_system_id 31_000_005

  defp located_character(attrs \\ %{}) do
    character = Factory.insert(:character, attrs)

    {:ok, character} =
      Character.update_location(character, %{solar_system_id: @location_system_id})

    {:ok, character} = Character.update_ship(character, %{ship: 587, ship_name: "Scout"})
    {:ok, character} = Character.update_online(character, %{online: true})
    character
  end

  describe "GET /api/characters" do
    test "returns identity fields only, without location, ship or online status", %{conn: conn} do
      character = located_character()

      body = conn |> get("/api/characters") |> json_response(200)

      returned = Enum.find(body["data"], &(&1["eve_id"] == character.eve_id))
      assert returned, "the located character is listed"
      assert returned |> Map.keys() |> Enum.sort() == @identity_keys
    end
  end

  describe "GET /api/map/audit" do
    setup :setup_map_authentication_without_server

    test "describes the acting character by identity fields only", %{conn: conn, map: map} do
      character = located_character()
      user = Factory.insert(:user)

      Factory.insert(:map_audit_event, %{
        entity_id: map.id,
        user_id: user.id,
        character_id: character.id,
        entity_type: :map,
        event_type: :system_added
      })

      body =
        conn
        |> get("/api/map/audit", %{"slug" => map.slug, "period" => "1D"})
        |> json_response(200)

      assert [%{"character" => returned}] = body["data"]
      assert returned["eve_id"] == character.eve_id
      assert returned |> Map.keys() |> Enum.sort() == @identity_keys
    end
  end

  describe "GET /api/map/character-activity" do
    setup :setup_map_authentication_without_server

    test "describes the active character by identity fields only", %{conn: conn, map: map} do
      character = located_character()
      user = Factory.insert(:user)

      Factory.insert(:map_audit_event, %{
        entity_id: map.id,
        user_id: user.id,
        character_id: character.id,
        entity_type: :map,
        event_type: :signatures_added,
        event_data: %{"signatures" => ["ABC-123"]}
      })

      body =
        conn
        |> get("/api/map/character-activity", %{"slug" => map.slug})
        |> json_response(200)

      assert [%{"character" => returned, "signatures" => 1}] = body["data"]
      assert returned["eve_id"] == character.eve_id
      assert returned |> Map.keys() |> Enum.sort() == @identity_keys
    end
  end

  describe "GET /api/maps/:map_identifier/tracked-characters" do
    setup :setup_map_authentication_without_server

    test "still returns the tracked character's location", %{conn: conn, map: map} do
      character = located_character()

      Factory.insert(:map_character_settings, %{
        map_id: map.id,
        character_id: character.id,
        tracked: true
      })

      body = conn |> get("/api/maps/#{map.slug}/tracked-characters") |> json_response(200)

      assert [%{"character" => returned}] = body["data"]
      assert returned["solar_system_id"] == @location_system_id
      assert returned["ship"] == 587
    end
  end
end
