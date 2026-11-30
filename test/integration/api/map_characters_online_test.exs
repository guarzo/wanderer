defmodule WandererAppWeb.MapCharactersOnlineTest do
  @moduledoc """
  The map character endpoints report a character's online status as its
  tracker last saw it, while its tracker pool is running. The database copy of
  `online` is never updated.
  """
  use WandererAppWeb.ApiCase, async: false

  alias WandererApp.Character.Tracker
  alias WandererAppWeb.Factory

  setup :setup_map_authentication_without_server
  setup :create_online_tracked_character

  test "GET tracked-characters reports the tracker's online status", %{conn: conn, map: map} do
    assert %{"data" => [%{"character" => %{"online" => true}}]} =
             conn |> get("/api/maps/#{map.slug}/tracked-characters") |> json_response(200)
  end

  test "GET user-characters reports the tracker's online status", %{conn: conn, map: map} do
    assert %{"data" => [%{"characters" => [%{"online" => true}]}]} =
             conn |> get("/api/maps/#{map.slug}/user-characters") |> json_response(200)
  end

  test "the tracker's status wins over a cached copy loaded from the database",
       %{conn: conn, map: map, character: character} do
    WandererApp.Character.update_character(character.id, %{online: false})

    assert %{"data" => [%{"character" => %{"online" => true}}]} =
             conn |> get("/api/maps/#{map.slug}/tracked-characters") |> json_response(200)
  end

  test "reports online status as unknown without tracker state",
       %{conn: conn, map: map, character: character} do
    Cachex.del(:character_state_cache, character.id)

    assert %{"data" => [%{"character" => %{"online" => nil}}]} =
             conn |> get("/api/maps/#{map.slug}/tracked-characters") |> json_response(200)
  end

  test "reports online status as unknown when no running pool holds the character",
       %{conn: conn, map: map, character: character} do
    Registry.unregister(:unique_tracker_pool_registry, {:online_fixture, character.id})

    assert %{"data" => [%{"character" => %{"online" => nil}}]} =
             conn |> get("/api/maps/#{map.slug}/tracked-characters") |> json_response(200)
  end

  test "reports a deleted character's online status as unknown",
       %{conn: conn, map: map, character: character} do
    {:ok, _} = WandererApp.Api.Character.mark_as_deleted(character)

    assert %{"data" => [%{"character" => %{"online" => nil}}]} =
             conn |> get("/api/maps/#{map.slug}/tracked-characters") |> json_response(200)
  end

  defp create_online_tracked_character(%{map: map}) do
    unless Process.whereis(:unique_tracker_pool_registry) do
      start_supervised!({Registry, keys: :unique, name: :unique_tracker_pool_registry})
    end

    user = Factory.insert(:user, %{})
    character = Factory.insert(:character, %{user_id: user.id})

    Cachex.put(
      :character_state_cache,
      character.id,
      Tracker.new(character_id: character.id, is_online: true)
    )

    # The test process stands in for a running tracker pool holding the character.
    Registry.register(:unique_tracker_pool_registry, {:online_fixture, character.id}, [
      character.id
    ])

    on_exit(fn ->
      Cachex.del(:character_state_cache, character.id)
      Cachex.del(:character_cache, character.id)
    end)

    Factory.insert(:map_character_settings, %{
      map_id: map.id,
      character_id: character.id,
      tracked: true
    })

    %{character: character}
  end
end
