<script lang="ts">
import Section from "../../patterns/Section.svelte";
import Select from "../../primitives/Select.svelte";

const options = [
    { value: "", label: "Default" },
    { value: "en", label: "English" },
    { value: "pt-br", label: "Portuguese (Brazil)" },
];
let value = $state("");
let picked = $state("nothing");
let callbacks = $state("off");
let chat = $state<string>();
</script>

<section>
    <h2>Select</h2>
    <div class="line">
        <Select
            label="Language"
            icon="globe"
            {options}
            bind:value
            action={{ label: "Add Localization", onclick: () => {} }}
            onchange={(next) => (picked = JSON.stringify(next))}
        />
        <Select label="Language" {options} value="en" />
        <span>Picked: {picked}</span>
    </div>
    <Section>
        <Select
            row
            label="Inline-style callbacks"
            options={[
                { value: "off", label: "Off" },
                { value: "auto", label: "If message inaccessible" },
                { value: "on", label: "Always" },
            ]}
            bind:value={callbacks}
        />
        <!-- Two chats of one name. -->
        <Select
            row
            label="Chat"
            options={[
                { value: "1", label: "News" },
                { value: "2", label: "News" },
                { value: "3", label: "Offers" },
            ]}
            action={{ label: "News", onclick: () => {} }}
            bind:value={chat}
        />
    </Section>
</section>
