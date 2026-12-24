<script lang="ts">
import Row from "$ui/patterns/Row.svelte";
import { project } from "../project";
import { openLink } from "../telegram";
import Brand from "./Brand.svelte";

// A row, for a card that the caller brings.
const path = project.repo.replace(/^https?:\/\/(www\.)?github\.com\//, "");
</script>

<Row
    label={path}
    description="{project.licence} · Serverless"
    strong
    chevron
    onclick={() => openLink(project.repo)}
>
    {#snippet leading()}<Brand name="github" />{/snippet}
</Row>
