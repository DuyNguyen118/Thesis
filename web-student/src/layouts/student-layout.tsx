import { FileUp, LayoutDashboard, UserRound } from "lucide-react";
import { NavLink, Outlet } from "react-router";
import { Block } from "@/components/ui";

const menu = [
    { to: "/home", label: "Tổng quan", icon: LayoutDashboard },
    { to: "/submit", label: "Nộp hồ sơ", icon: FileUp },
    { to: "/profile", label: "Hồ sơ cá nhân", icon: UserRound },
]

/** Khung chung của các màn sau đăng nhập: menu bên trái (nằm ngang phía trên khi màn hình hẹp), nội dung bên phải. */
export function StudentLayout() {
    return (
        <Block flex className="md:flex-row">
            <nav className="flex shrink-0 gap-1 overflow-x-auto p-3 bg-base border-b border-tertiary md:w-56 md:flex-col md:border-b-0 md:border-r">
                {menu.map(({ to, label, icon: Icon }) => (
                    <NavLink
                        key={to}
                        to={to}
                        className={({ isActive }) =>
                            `flex shrink-0 items-center gap-2 px-3 py-2 rounded-md font-[500] text-body-md transition ${
                                isActive ? "bg-primary text-white-default" : "text-default hover:text-primary"
                            }`
                        }
                    >
                        <Icon className="size-4" />
                        {label}
                    </NavLink>
                ))}
            </nav>
            <main className="flex min-w-0 flex-1 flex-col">
                <Outlet />
            </main>
        </Block>
    );
}
