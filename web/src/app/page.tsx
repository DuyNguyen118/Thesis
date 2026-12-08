"use client"
import { Block } from "@/components/ui/block";
import { Button } from "@/components/ui/button";
import { useState } from "react";

export default function Home() {
    const [state, setState] = useState(0)

    const increaseNumber = () => {
        setState(state + 1)
    }
    return (
        <Block flex>
            <Button type="button" onClick={increaseNumber}>
                <p className="text-default font-[400] text-body-md">Hi</p>
            </Button>
            <p>{state}</p>
        </Block>
    );
}
