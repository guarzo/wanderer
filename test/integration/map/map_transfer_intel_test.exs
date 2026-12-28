defmodule WandererApp.Map.MapTransferIntelTest do
  @moduledoc """
  Map transfers on a map that inherits intel from a source map.

  An import writes straight to the database, so inherited systems have to be synced from the
  source once the map resumes. An export must not carry inherited records, because importing
  them again would turn them into the map's own.
  """

  use WandererApp.DataCase, async: false

  import Mox
  import WandererApp.MapTestHelpers

  alias WandererApp.Api
  alias WandererApp.Map.IntelSync
  alias WandererApp.Map.Maintenance
  alias WandererApp.Map.Operations.Transfer

  # Jita is on both maps, Amarr only on the subscriber.
  @shared_system 30_000_142
  @own_system 30_002_187

  setup do
    setup_ddrt_mocks()
    setup_system_static_info_cache()

    previous = Application.get_env(:wanderer_app, :intel_sharing_enabled)
    on_exit(fn -> Application.put_env(:wanderer_app, :intel_sharing_enabled, previous) end)
    Application.put_env(:wanderer_app, :intel_sharing_enabled, true)

    for {id, name} <- [{@shared_system, "Jita"}, {@own_system, "Amarr"}] do
      insert(:solar_system, %{solar_system_id: id, solar_system_name: name})
    end

    user = insert(:user)
    character = insert(:character, %{user_id: user.id})
    source_map = insert(:map, %{owner_id: character.id})
    subscriber_map = insert(:map, %{owner_id: character.id})

    source_system =
      insert(:map_system, %{
        map_id: source_map.id,
        solar_system_id: @shared_system,
        visible: true
      })

    {:ok, source_system} =
      Api.MapSystem.update_intel(source_system, %{description: "Source intel", status: 2})

    create_comment(source_system, character, "Source comment")
    create_structure(source_system, "Source citadel")

    {:ok, _} = WandererApp.MapRepo.set_intel_source_map(subscriber_map, source_map.id)

    %{
      user: user,
      character: character,
      source_map: source_map,
      subscriber_map: subscriber_map
    }
  end

  describe "import/5 on a map with an intel source" do
    test "restores source values the import replaced and keeps the map's own systems", ctx do
      insert_subscriber_system(ctx, @shared_system)
      insert_subscriber_system(ctx, @own_system)
      :ok = ensure_map_started(ctx.subscriber_map.id)

      import_map(ctx, document([@shared_system, @own_system]), overwrite_existing: true)

      assert %{description: "Source intel", status: 2} = subscriber_system(ctx, @shared_system)
      assert %{description: "From file", status: 1} = subscriber_system(ctx, @own_system)

      # Connected clients load systems from the running map, not from the database.
      assert %{description: "Source intel", status: 2} = running_system(ctx, @shared_system)
    end

    test "syncs newly imported systems the source also has", ctx do
      :ok = ensure_map_started(ctx.subscriber_map.id)

      import_map(ctx, document([@shared_system]))

      system = subscriber_system(ctx, @shared_system)
      source_map_id = ctx.source_map.id

      assert %{description: "Source intel", status: 2} = system

      assert [%{text: "Source comment", inherited_from_map_id: ^source_map_id}] =
               Api.MapSystemComment.by_system_id!(system.id)

      assert [%{name: "Source citadel", inherited_from_map_id: ^source_map_id}] =
               Api.MapSystemStructure.by_system_id!(system.id)
    end

    test "resumes and keeps imported values when the source map was deleted", ctx do
      insert_subscriber_system(ctx, @shared_system)
      :ok = ensure_map_started(ctx.subscriber_map.id)
      {:ok, _} = Api.Map.mark_as_deleted(ctx.source_map)

      import_map(ctx, document([@shared_system]), overwrite_existing: true)

      assert %{description: "From file", status: 1} = subscriber_system(ctx, @shared_system)
    end

    @tag :capture_log
    test "resumes when the sync fails", ctx do
      insert_subscriber_system(ctx, @shared_system)
      :ok = ensure_map_started(ctx.subscriber_map.id)
      test_pid = self()

      stub(Test.PubSubMock, :broadcast!, fn
        _server, _topic, %{event: :system_comment_added} ->
          send(test_pid, :sync_reached)
          raise "broadcast failed"

        _server, _topic, _message ->
          :ok
      end)

      import_map(ctx, document([@shared_system]), overwrite_existing: true)

      assert_received :sync_reached
      assert WandererApp.Map.get_map!(ctx.subscriber_map.id).systems[@shared_system]
    end

    test "keeps imported values when intel sharing is off", ctx do
      insert_subscriber_system(ctx, @shared_system)
      Application.put_env(:wanderer_app, :intel_sharing_enabled, false)
      :ok = ensure_map_started(ctx.subscriber_map.id)

      import_map(ctx, document([@shared_system]), overwrite_existing: true)

      assert %{description: "From file", status: 1} = subscriber_system(ctx, @shared_system)
    end

    test "does not sync when maintenance ends without an import", ctx do
      insert_subscriber_system(ctx, @shared_system)
      :ok = ensure_map_started(ctx.subscriber_map.id)

      :ok = Maintenance.enable(ctx.subscriber_map.id)
      resume(ctx.subscriber_map.id)

      assert %{description: nil} = subscriber_system(ctx, @shared_system)
    end
  end

  describe "export/2 on a map with an intel source" do
    setup ctx do
      system = insert_subscriber_system(ctx, @shared_system)
      create_comment(system, ctx.character, "Own comment")
      create_structure(system, "Own citadel")

      {:ok, _} =
        IntelSync.sync_system(ctx.subscriber_map.id, ctx.source_map.id, @shared_system)

      %{system: system}
    end

    test "leaves out inherited comments and structures", ctx do
      {:ok, document} = Transfer.export(ctx.subscriber_map.id)

      assert [%{"text" => "Own comment"}] = document["comments"]
      assert [%{"name" => "Own citadel"}] = document["structures"]
    end

    test "re-importing the map's own file after a sync creates no local copies", ctx do
      :ok = ensure_map_started(ctx.subscriber_map.id)
      {:ok, document} = Transfer.export(ctx.subscriber_map.id)

      # A sync replaces inherited records, so the ids in the file no longer exist.
      {:ok, _} =
        IntelSync.sync_system(ctx.subscriber_map.id, ctx.source_map.id, @shared_system)

      import_map(ctx, document)

      comments = Api.MapSystemComment.by_system_id!(ctx.system.id)
      structures = Api.MapSystemStructure.by_system_id!(ctx.system.id)

      assert %{
               comments: comments |> Enum.map(& &1.text) |> Enum.sort(),
               structures: structures |> Enum.map(& &1.name) |> Enum.sort()
             } == %{
               comments: ["Own comment", "Source comment"],
               structures: ["Own citadel", "Source citadel"]
             }
    end

    test "still carries inherited records when intel sharing is off", ctx do
      Application.put_env(:wanderer_app, :intel_sharing_enabled, false)

      {:ok, document} = Transfer.export(ctx.subscriber_map.id)

      assert document["comments"] |> Enum.map(& &1["text"]) |> Enum.sort() ==
               ["Own comment", "Source comment"]

      assert length(document["structures"]) == 2
    end
  end

  defp import_map(ctx, document, opts \\ []) do
    map_id = ctx.subscriber_map.id

    :ok = Maintenance.enable(map_id)
    {:ok, _} = Transfer.import(map_id, document, ctx.user.id, ctx.character.id, opts)
    resume(map_id)
  end

  # The start event fires after the sync task was started, so waiting for the event and then
  # for the running tasks covers the whole sync.
  defp resume(map_id) do
    event = [:wanderer_app, :map, :started]
    ref = :telemetry_test.attach_event_handlers(self(), [event])

    :ok = Maintenance.disable(map_id)
    assert_receive {^event, ^ref, _measurements, _metadata}, 5_000
    :telemetry.detach(ref)

    refute Maintenance.enabled?(map_id)
    wait_for_background_tasks()
  end

  defp wait_for_background_tasks do
    for pid <- Task.Supervisor.children(WandererApp.TaskSupervisor) do
      ref = Process.monitor(pid)
      assert_receive {:DOWN, ^ref, :process, ^pid, _reason}, 5_000
    end

    :ok
  end

  defp document(solar_system_ids) do
    systems =
      for id <- solar_system_ids do
        %{
          "solar_system_id" => id,
          "visible" => true,
          "description" => "From file",
          "status" => 1
        }
      end

    %{"version" => 2, "systems" => systems}
  end

  defp insert_subscriber_system(ctx, solar_system_id) do
    insert(:map_system, %{
      map_id: ctx.subscriber_map.id,
      solar_system_id: solar_system_id,
      visible: true
    })
  end

  defp subscriber_system(ctx, solar_system_id) do
    {:ok, system} =
      WandererApp.MapSystemRepo.get_by_map_and_solar_system_id(
        ctx.subscriber_map.id,
        solar_system_id
      )

    system
  end

  defp running_system(ctx, solar_system_id),
    do: Map.fetch!(WandererApp.Map.get_map!(ctx.subscriber_map.id).systems, solar_system_id)

  defp create_comment(system, character, text) do
    Api.MapSystemComment.create!(%{system_id: system.id, character_id: character.id, text: text})
  end

  defp create_structure(system, name) do
    Api.MapSystemStructure.create!(%{
      system_id: system.id,
      solar_system_id: system.solar_system_id,
      solar_system_name: "Jita",
      structure_type_id: "35832",
      structure_type: "Astrahus",
      character_eve_id: "90000001",
      name: name
    })
  end
end
